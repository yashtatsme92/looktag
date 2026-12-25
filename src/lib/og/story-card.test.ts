import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  STORY_HEIGHT,
  STORY_LOOK_PHOTO,
  STORY_SAFE_BOTTOM,
  STORY_SAFE_TOP,
  STORY_WIDTH,
  storyCreatorFooter,
  storyCreatorLayout,
  storyCreatorSlots,
  storyCreatorSvg,
  storyLookFooter,
  storyLookImageSrc,
  storyLookSvg,
  storyPieceLines,
  storyTextBaselines,
} from "./story-card.ts";

function assertSafeText(svg: string) {
  const ys = storyTextBaselines(svg);
  assert.ok(ys.length > 0, "expected text");
  for (const y of ys) {
    assert.ok(y >= STORY_SAFE_TOP && y <= STORY_SAFE_BOTTOM, `text y ${y} outside safe zone`);
  }
}

describe("story card SVG", () => {
  it("is a 1080×1920 look card with an r12 552×736 cover and no prices", () => {
    const svg = storyLookSvg({
      id: "look-1",
      title: "Sunday Coat",
      handle: "maya",
      pieces: [
        { brand: "COS", name: "Wool Coat", price: "EUR 999" } as { brand: string; name: string },
        { brand: "COS", name: "Wool Coat" },
        { brand: "", name: "Cashmere Knit" },
        { brand: "Uniqlo", name: "Tee" },
        { brand: "A.P.C", name: "Bag" },
        { brand: "Extra", name: "Fifth piece" },
      ],
    });
    assert.match(svg, new RegExp(`width="${STORY_WIDTH}"`));
    assert.match(svg, new RegExp(`height="${STORY_HEIGHT}"`));
    assert.match(svg, new RegExp(`width="${STORY_LOOK_PHOTO.w}" height="${STORY_LOOK_PHOTO.h}"`));
    assert.match(svg, /rx="12"/);
    const text = svg.replace(/<[^>]+>/g, "");
    assert.match(svg, /LOOKTAG/);
    assert.match(svg, /Sunday Coat/);
    assert.match(svg, /@maya/);
    assert.match(svg, /font-weight="600">COS</);
    assert.match(text, /COS · Wool Coat/);
    assert.equal((text.match(/COS · Wool Coat/g) ?? []).length, 1);
    assert.match(text, /Cashmere Knit/);
    assert.match(text, /Uniqlo · Tee/);
    assert.match(text, /A\.P\.C · Bag/);
    assert.doesNotMatch(svg, /Fifth piece/);
    assert.doesNotMatch(svg, /EUR 999|\$|price|follower/i);
    assert.match(svg, /thelooktag\.com\/maya/);
    assert.doesNotMatch(svg, /Shop my looks/);
    assertSafeText(svg);
    assert.equal(storyPieceLines([
      { brand: "COS", name: "Wool Coat" },
      { brand: "cos", name: "wool coat" },
      { name: "Only name" },
      { brand: "Brand only", name: "" },
    ]).join("|"), "COS · Wool Coat|Only name|Brand only");
  });

  it("escapes XML, wraps a long title, and drops the handle when a look has none", () => {
    const svg = storyLookSvg({
      id: "house<1>",
      title: "Column <script> & silk for a very long evening name that should wrap",
      handle: "",
      pieces: [],
    });
    assert.ok(svg.includes("&lt;script&gt;"));
    assert.ok(svg.includes("&amp;"));
    assert.equal(svg.includes("<script>"), false);
    assert.doesNotMatch(svg, /@/);
    assert.ok(svg.includes("thelooktag.com/looks/house&lt;1&gt;"));
    assert.equal(storyLookFooter({ id: "house<1>", handle: "" }), "thelooktag.com/looks/house<1>");
    assert.equal(storyTextBaselines(svg).length >= 2, true);
    assertSafeText(svg);
  });

  it("picks creator layouts and footers for 3, 2, 1 and 0 looks", () => {
    assert.equal(storyCreatorLayout(0), "monogram");
    assert.equal(storyCreatorLayout(1), "single");
    assert.equal(storyCreatorLayout(2), "pair");
    assert.equal(storyCreatorLayout(4), "collage");
    assert.equal(storyCreatorSlots("collage")[0]?.w, 612);
    assert.equal(storyCreatorSlots("collage")[1]?.w, 300);
    assert.equal(storyCreatorSlots("pair")[1]?.y, 381);
    assert.equal(storyCreatorSlots("single")[0]?.w, 600);
    assert.equal(storyCreatorSlots("monogram").length, 0);

    const empty = storyCreatorSvg({ displayName: "Maya Chen", handle: "maya", lookCount: 0, looks: [] });
    assert.match(empty, />M</);
    assert.match(empty, /thelooktag\.com\/maya/);
    assert.doesNotMatch(empty, /Shop my looks/);
    assert.doesNotMatch(empty, /follower|€|\$[0-9]/i);
    assertSafeText(empty);

    const one = storyCreatorSvg({ displayName: "Ada", handle: "ada", lookCount: 1, looks: [{}] });
    assert.match(one, /Shop my looks/);
    assert.match(one, /width="888"/);
    assertSafeText(one);

    const two = storyCreatorSvg({ displayName: "Ada", handle: "ada", lookCount: 2, looks: [{}, {}] });
    assert.match(two, /width="440"/);
    assertSafeText(two);

    const three = storyCreatorSvg({
      displayName: "Maya <Chen>",
      handle: "maya",
      lookCount: 8,
      looks: [{}, {}, {}],
    });
    assert.ok(three.includes("Maya &lt;Chen&gt;"));
    assert.match(three, /Shop my looks/);
    assert.match(three, /thelooktag\.com\/maya/);
    assert.match(three, /width="612"/);
    assert.match(three, /width="300"/);
    assert.doesNotMatch(three, /follower|price|€/i);
    assertSafeText(three);
    assert.equal(storyCreatorFooter({ handle: "maya", lookCount: 0 }), "thelooktag.com/maya");
    assert.equal(storyCreatorFooter({ handle: "maya", lookCount: 3 }), "Shop my looks · thelooktag.com/maya");
  });

  it("prefers the detail JPEG before the card image", () => {
    assert.equal(
      storyLookImageSrc({
        imageSrc: "/original.jpg",
        images: { jpeg: { detail: "/detail.jpg", card: "/card.jpg" }, card: "/webp-card.jpg" },
      }),
      "/detail.jpg",
    );
    assert.equal(storyLookImageSrc({ imageSrc: "/original.jpg", images: { jpeg: { card: "/card.jpg" } } }), "/card.jpg");
  });
});
