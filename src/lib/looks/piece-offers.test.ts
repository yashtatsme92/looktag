import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { syncTag, visualShopTarget } from "./offers.ts";
import {
  editPieceShopLink,
  pieceOfferPills,
  pieceShopLink,
  selectPieceOffer,
} from "./piece-offers.ts";
import type { ProductTag } from "./types.ts";

function tag(extra: Partial<ProductTag> = {}): ProductTag {
  return {
    id: "t1",
    x: 50,
    y: 50,
    name: "Linen shirt",
    brand: "",
    price: "89",
    currency: "EUR",
    url: "",
    retailerId: "",
    offers: [],
    wornUrl: "",
    wornRetailerId: "",
    ...extra,
  };
}

const offers = [
  { id: "o1", url: "https://www.zalando.de/linen-shirt.html", price: "89.00", currency: "EUR", retailerId: "zalando" },
  { id: "o2", url: "https://www.cos.com/linen-shirt.html", price: "59.00", currency: "EUR", retailerId: "cos" },
  { id: "o3", url: "https://www.zara.com/linen-shirt.html", price: "39.95", currency: "EUR", retailerId: "zara" },
];

describe("create piece shop-link pills", () => {
  it("labels each offer with the piece and retailer, in found order, with no price", () => {
    const pills = pieceOfferPills(tag({ offers }));
    assert.deepEqual(
      pills.map((pill) => pill.label),
      ["Linen shirt · Zalando", "Linen shirt · COS", "Linen shirt · Zara"],
    );
    for (const pill of pills) {
      assert.doesNotMatch(pill.label, /\d|[€$£]|EUR|price|cheap/i);
    }
  });

  it("falls back to the retailer when the piece has no name, and skips blank or duplicate urls", () => {
    const pills = pieceOfferPills(
      tag({
        name: "  ",
        offers: [...offers, { ...offers[0], id: "dup" }, { id: "blank", url: " ", price: "1", currency: "EUR", retailerId: "" }],
      }),
    );
    assert.equal(pills.length, 3);
    assert.equal(pills[0].label, "Zalando");
  });

  it("selecting a pill makes that offer the shop link and the active pill, and survives save", () => {
    const start = tag({ offers });
    assert.equal(pieceOfferPills(start).filter((pill) => pill.selected).length, 1);
    const picked = selectPieceOffer(start, offers[2]);
    assert.equal(pieceShopLink(picked), offers[2].url);
    assert.deepEqual(
      pieceOfferPills(picked).map((pill) => pill.selected),
      [false, false, true],
    );
    const saved = syncTag(picked);
    assert.equal(visualShopTarget(saved)?.url, offers[2].url);
    const swapped = syncTag(selectPieceOffer(saved, offers[1]));
    assert.equal(visualShopTarget(swapped)?.url, offers[1].url);
    assert.deepEqual(
      pieceOfferPills(swapped).map((pill) => pill.selected),
      [false, true, false],
    );
  });

  it("keeps a pasted link as the shop link when there are no offers", () => {
    const typed = editPieceShopLink(tag(), "https://www.zara.com/coat.html", "zara");
    assert.equal(typed.url, "https://www.zara.com/coat.html");
    assert.equal(typed.retailerId, "zara");
    assert.equal(typed.wornUrl, "");
    assert.equal(pieceShopLink(syncTag(typed)), "https://www.zara.com/coat.html");
  });

  it("lets a typed link replace a picked offer", () => {
    const picked = selectPieceOffer(tag({ offers }), offers[1]);
    const typed = editPieceShopLink(picked, "https://www.arket.com/shirt.html", undefined);
    assert.equal(pieceShopLink(syncTag(typed)), "https://www.arket.com/shirt.html");
  });
});

describe("create piece card markup", () => {
  const src = readFileSync("src/components/looks/phone-create.tsx", "utf8");
  const chip = src.slice(src.indexOf("function PieceChip("), src.indexOf("function applyRetailer("));
  const editor = readFileSync("src/components/looks/look-editor.tsx", "utf8");

  it("keeps the locked Shop link → Piece → Brand → Link a Style order", () => {
    const shop = chip.indexOf('aria-label="Shop link"');
    const piece = chip.indexOf('aria-label="Piece"');
    const brand = chip.indexOf('aria-label="Brand"');
    const style = chip.indexOf("<StyleLinkField");
    assert.ok(shop > 0 && piece > shop && brand > piece && style > brand, JSON.stringify({ shop, piece, brand, style }));
    const pills = chip.indexOf("create-piece-offer-list");
    assert.ok(pills > shop && pills < piece, "offer pills sit with the Shop link");
  });

  it("renders offer pills and a Find links trigger wired to handleSearchPin", () => {
    assert.match(chip, /pieceOfferPills\(tag\)/);
    assert.match(chip, /selectPieceOffer\(tag, pill\)/);
    assert.match(chip, /aria-pressed=\{pill\.selected\}/);
    assert.match(chip, /onClick=\{onSearch\}/);
    assert.match(chip, /"Find links"/);
    assert.match(src, /onSearch=\{onSearchPin \? \(\) => onSearchPin\(selected\) : undefined\}/);
    assert.match(editor, /onSearchPin=\{\(tag\) => void handleSearchPin\(tag\)\}/);
    assert.match(editor, /searchingId=\{searchingId\}/);
  });

  it("never renders prices or cheapest wording in the piece card", () => {
    assert.doesNotMatch(chip, /price|currency|€|\bEUR\b|cheap/i);
    const helper = readFileSync("src/lib/looks/piece-offers.ts", "utf8");
    const labelLines = helper.split("\n").filter((line) => /label:/.test(line));
    for (const line of labelLines) assert.doesNotMatch(line, /price|currency/i);
  });
});
