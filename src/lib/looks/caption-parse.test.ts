import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseInstagramCaption, type CaptionParseResult } from "./caption-parse.ts";

function brands(result: CaptionParseResult) {
  return result.suggestions.map((item) => `${item.name}|${item.brand}|${item.source}|${item.retailerId ?? ""}|${item.handle ?? ""}|${item.url ?? ""}`);
}

const PRICE = /(?:[$€£₹]\s?\d|\d[\d.,]*\s?(?:€|\$|£|₹)|\b\d+\s?%\s?off\b|\bcode\s+[A-Z0-9]+\b)/i;

describe("parseInstagramCaption", () => {
  it("parses an English caption and drops hashtags, prices, codes, and noise", () => {
    const result = parseInstagramCaption(`Autumn layers in the city.

Coat: Toteme
Boots – Paris Texas
Bag: @cosstores

Shop the look https://www.zalando.de/toteme-coat
https://www.instagram.com/p/abc123
https://instagr.am/p/zzz

#ootd #ad €120 $80 £50 ₹999 20% off use code SAVE20
link in bio
paid partnership
follow @someone
save this
comment LOOK for the link
gifted
ad`);
    assert.equal(result.title, "Autumn layers in the city");
    assert.match(result.cleanedCaption, /Coat: Toteme/);
    assert.doesNotMatch(result.cleanedCaption, /#ootd|#ad|link in bio|shop the look|paid partnership|follow @someone|save this|comment LOOK|gifted|SAVE20|20% off/i);
    assert.doesNotMatch(JSON.stringify(result), PRICE);
    assert.deepEqual(result.links, ["https://www.zalando.de/toteme-coat"]);
    assert.equal(result.suggestions.some((item) => item.name === "Coat" && item.brand === "Toteme" && item.retailerId === "toteme"), true);
    assert.equal(result.suggestions.some((item) => item.name === "Boots" && item.brand === "Paris Texas"), true);
    assert.equal(result.suggestions.some((item) => item.name === "Bag" && item.brand === "COS" && item.handle === "@cosstores" && item.retailerId === "cos"), true);
    assert.equal(JSON.stringify(result).includes("instagram.com"), false);
    assert.equal(JSON.stringify(result).includes("instagr.am"), false);
  });

  it("reads German labelled lines", () => {
    const result = parseInstagramCaption(`Sonntag in Berlin

Mantel: @toteme
Schuhe – Paris Texas`);
    assert.equal(result.title, "Sonntag in Berlin");
    assert.deepEqual(
      result.suggestions.map((item) => ({ name: item.name, brand: item.brand, handle: item.handle, retailerId: item.retailerId })),
      [
        { name: "Mantel", brand: "Toteme", handle: "@toteme", retailerId: "toteme" },
        { name: "Schuhe", brand: "Paris Texas", handle: undefined, retailerId: undefined },
      ],
    );
  });

  it("skips a hashtag-only first line and strips leading emoji", () => {
    const result = parseInstagramCaption(`#ootd #berlin

✨ Weekend layers ✨
Jacket: Arket`);
    assert.equal(result.title, "Weekend layers");
    assert.equal(result.suggestions[0]?.name, "Jacket");
    assert.equal(result.suggestions[0]?.brand, "Arket");
    assert.equal(result.suggestions[0]?.retailerId, "arket");
  });

  it("pairs @mentions and known retailers, and normalises aliases", () => {
    const result = parseInstagramCaption(`Wearing @ganni today
HM tee
Jeans: Levis
Shirt: APC
Dress: Other Stories
Toteme coat https://www.zalando.de/coat`);
    assert.equal(result.suggestions.some((item) => item.brand === "Ganni" && item.handle === "@ganni" && item.retailerId === "ganni"), true);
    assert.equal(result.suggestions.some((item) => item.brand === "H&M" && item.name === "Tee" && item.retailerId === "hm"), true);
    assert.equal(result.suggestions.some((item) => item.brand === "Levi's" && item.name === "Jeans"), true);
    assert.equal(result.suggestions.some((item) => item.brand === "A.P.C." && item.name === "Shirt"), true);
    assert.equal(result.suggestions.some((item) => item.brand === "& Other Stories" && item.retailerId === "stories"), true);
    const toteme = result.suggestions.find((item) => item.brand === "Toteme" && item.name === "Coat");
    assert.equal(toteme?.url, "https://www.zalando.de/coat");
    assert.ok(result.links.includes("https://www.zalando.de/coat"));
  });

  it("ignores the creator handle and Instagram hosts", () => {
    const result = parseInstagramCaption("@me coat @toteme\nhttps://instagram.com/p/1 https://shop.mango.com/bag", {
      creatorHandle: "@me",
    });
    assert.equal(result.suggestions.some((item) => item.handle === "@me" || item.brand === "Me"), false);
    assert.equal(result.suggestions.some((item) => item.brand === "Toteme"), true);
    assert.deepEqual(result.links, ["https://shop.mango.com/bag"]);
  });

  it("de-duplicates and keeps at most 8 suggestions", () => {
    const result = parseInstagramCaption(`Coat: Toteme
Toteme coat
@toteme coat
Jacket: Alpha
Blazer: Beta
Shirt: Gamma
Dress: Delta
Skirt: Epsilon
Jeans: Zeta
Boots: Eta
Bag: Theta`);
    const toteme = result.suggestions.filter((item) => item.brand === "Toteme");
    assert.equal(toteme.length, 1);
    assert.equal(result.suggestions.length, 8);
    assert.equal(result.suggestions.some((item) => item.brand === "Theta"), false);
    assert.deepEqual(brands(result).slice(0, 1), ["Coat|Toteme|label|toteme|@toteme|"]);
  });

  it("caps input at 4000 characters", () => {
    const head = "Coat: Toteme\n";
    const text = `${head}${"x".repeat(5000)}\nJacket: Zara`;
    assert.ok(text.length > 4000);
    const result = parseInstagramCaption(text);
    assert.equal(result.suggestions.some((item) => item.brand === "Toteme"), true);
    assert.equal(result.suggestions.some((item) => item.brand === "Zara"), false);
    assert.ok(result.cleanedCaption.length <= 4000);
  });

  it("returns an empty result for blank text", () => {
    assert.deepEqual(parseInstagramCaption("  \n\t "), {
      title: "",
      cleanedCaption: "",
      suggestions: [],
      links: [],
    });
  });

  it("sentence-cases a shouted title and cuts on a word boundary", () => {
    const result = parseInstagramCaption(`${"AUTUMN LAYERS IN THE CITY ".repeat(8)} extra`);
    assert.ok(result.title.length <= 80);
    assert.match(result.title, /^Autumn layers/);
    assert.equal(result.title.endsWith(" "), false);
  });
});
