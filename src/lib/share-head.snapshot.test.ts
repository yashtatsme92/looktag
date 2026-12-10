import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { houseShareMeta, lookShareMeta, shareCacheHeaders, shareHead } from "./share-meta.ts";

const look = {
  id: "seed-sunday-coat",
  userId: "editorial",
  title: "Sunday Coat",
  caption: "Camel wool, cream knit.",
  creator: "Maya Chen",
  imageSrc: "/looks/sunday-coat.webp",
  createdAt: 1,
  updatedAt: 1,
  tags: [
    {
      id: "coat",
      x: 50,
      y: 40,
      name: "Camel Coat",
      brand: "COS",
      price: "279",
      currency: "EUR",
      url: "https://www.cos.com/coat",
      retailerId: "cos",
    },
  ],
};

const house = {
  id: "label-atelier-noir",
  name: "Atelier Noir",
  handle: "ateliernoir",
  bio: "Evening tailoring.",
  city: "Paris",
  moods: ["evening"],
  scouted: true,
  status: "approved" as const,
  createdAt: 1,
};

describe("public head snapshots", () => {
  it("pins look, house, and feed head tags plus JSON-LD", () => {
    const origin = "https://looktag.example";
    const lookHead = shareHead(lookShareMeta(look, origin));
    const houseHead = shareHead(houseShareMeta(house, origin, "/looks/gallery-hour.webp"));
    const feed = {
      title: "Looktag",
      description:
        "Shoppable looks on the web and on your phone. Pin product pages from Zalando, Zara, COS and more — tap a piece to shop its product page.",
      cacheControl: shareCacheHeaders(true)["Cache-Control"],
    };
    assert.equal(lookHead.meta.find((row) => "title" in row && row.title)?.title, "Sunday Coat — Looktag");
    assert.equal(lookHead.links[0]?.href, "https://looktag.example/looks/seed-sunday-coat");
    assert.equal(lookHead.meta.find((row) => "property" in row && row.property === "og:image")?.content, "https://looktag.example/looks/sunday-coat.webp");
    assert.equal(lookHead.meta.find((row) => "name" in row && row.name === "twitter:card")?.content, "summary_large_image");
    const lookLd = JSON.parse(String(lookHead.scripts[0]?.children));
    assert.equal(lookLd["@type"], "CreativeWork");
    assert.equal(lookLd.mainEntity.itemListElement[0].item.name, "Camel Coat");
    assert.equal(houseHead.meta.find((row) => "title" in row && row.title)?.title, "Atelier Noir — Scouted on Looktag");
    assert.equal(houseHead.links[0]?.href, "https://looktag.example/houses/label-atelier-noir");
    const houseLd = JSON.parse(String(houseHead.scripts[0]?.children));
    assert.equal(houseLd["@type"], "Brand");
    assert.equal(houseLd.name, "Atelier Noir");
    assert.equal(feed.title, "Looktag");
    assert.match(feed.description, /Shoppable looks/);
    assert.equal(feed.cacheControl, "public, s-maxage=120, stale-while-revalidate=600");
  });
});
