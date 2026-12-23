import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import {
  CREATOR_OG_HEIGHT,
  CREATOR_OG_WIDTH,
  creatorOgLayoutKind,
  creatorOgPhotoSlots,
  creatorOgSvg,
} from "./creator-card.ts";
import { renderCreatorOgCard } from "./creator-card.server.ts";

describe("creator OG card layout", () => {
  it("uses a 3-up strip at 3+ looks and an editorial fallback below that", () => {
    assert.equal(creatorOgLayoutKind(0), "fallback");
    assert.equal(creatorOgLayoutKind(2), "fallback");
    assert.equal(creatorOgLayoutKind(3), "strip");
    const strip = creatorOgPhotoSlots("strip", 3);
    assert.equal(strip.length, 3);
    for (const slot of strip) {
      assert.equal(slot.w * 4, slot.h * 3);
    }
    assert.equal(creatorOgPhotoSlots("fallback", 0).length, 0);
    assert.equal(creatorOgPhotoSlots("fallback", 2).length, 2);
  });

  it("draws Looktag type on white with no prices", () => {
    const svg = creatorOgSvg(
      {
        displayName: "Maya Chen",
        handle: "maya-chen",
        lookCount: 4,
        looks: [],
      },
      3,
    );
    assert.match(svg, /LOOKTAG/);
    assert.match(svg, /Maya Chen/);
    assert.match(svg, /@maya-chen/);
    assert.match(svg, /#FFFFFF/);
    assert.match(svg, /#F4F4F4/);
    assert.match(svg, /#111111/);
    assert.doesNotMatch(svg, /€|EUR|\$[0-9]|price/i);
    const fallback = creatorOgSvg(
      { displayName: "Ada", handle: "ada-looks", lookCount: 1, looks: [] },
      1,
      "fallback",
    );
    assert.match(fallback, /1 look/);
    assert.doesNotMatch(fallback, /€|EUR|price/i);
  });
});

describe("creator OG card render", () => {
  it("rasterizes a 1200x630 PNG for a 3-up strip and a sparse fallback", async () => {
    const photo = "/looks/sunday-coat.webp";
    await readFile("public/looks/sunday-coat.webp");
    const strip = await renderCreatorOgCard({
      displayName: "Maya Chen",
      handle: "maya-chen",
      lookCount: 3,
      looks: [{ imageSrc: photo }, { imageSrc: "/looks/gallery-hour.webp" }, { imageSrc: "/looks/city-cut.webp" }],
    });
    assert.equal(strip.contentType, "image/png");
    assert.equal(strip.fallback, false);
    const stripMeta = await sharp(strip.body).metadata();
    assert.equal(stripMeta.width, CREATOR_OG_WIDTH);
    assert.equal(stripMeta.height, CREATOR_OG_HEIGHT);
    assert.equal(stripMeta.format, "png");

    const fallback = await renderCreatorOgCard({
      displayName: "Ada Lovelace",
      handle: "ada-looks",
      lookCount: 1,
      looks: [{ imageSrc: photo }],
    });
    const fallbackMeta = await sharp(fallback.body).metadata();
    assert.equal(fallbackMeta.width, CREATOR_OG_WIDTH);
    assert.equal(fallbackMeta.height, CREATOR_OG_HEIGHT);
  });

  it("keeps rendering when a look photo cannot be read", async () => {
    const card = await renderCreatorOgCard({
      displayName: "Maya Chen",
      handle: "maya-chen",
      lookCount: 3,
      looks: [
        { imageSrc: "/looks/does-not-exist.webp" },
        { imageSrc: "/looks/sunday-coat.webp" },
        { imageSrc: "/looks/gallery-hour.webp" },
      ],
    });
    const meta = await sharp(card.body).metadata();
    assert.equal(meta.width, 1200);
    assert.equal(meta.height, 630);
  });
});
