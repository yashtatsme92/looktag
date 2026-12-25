import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { renderCreatorOgCard } from "./creator-card.server.ts";
import { loadStoryImageBytes, renderStoryCreatorCard, renderStoryLookCard } from "./story-card.server.ts";

const PHOTO = "/looks/sunday-coat.webp";

async function darkPixels(png: Buffer, region: { left: number; top: number; width: number; height: number }) {
  const { data, info } = await sharp(png).extract(region).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let dark = 0;
  const channels = info.channels;
  for (let index = 0; index < data.length; index += channels) {
    const r = data[index] ?? 255;
    const g = data[index + 1] ?? 255;
    const b = data[index + 2] ?? 255;
    if (r < 48 && g < 48 && b < 48) dark += 1;
  }
  return dark;
}

describe("story card render", () => {
  it("rasterizes 1080×1920 PNGs for a look and creator 0/1/2/3 layouts", async () => {
    const look = await renderStoryLookCard(
      { id: "look-1", title: "Sunday Coat", handle: "maya", pieces: [{ brand: "COS", name: "Wool Coat" }] },
      { imageSrc: PHOTO },
    );
    assert.equal(look.contentType, "image/png");
    assert.ok(look.body.length > 1000);
    const lookMeta = await sharp(look.body).metadata();
    assert.equal(lookMeta.width, 1080);
    assert.equal(lookMeta.height, 1920);
    assert.equal(lookMeta.format, "png");

    const variants = [
      { lookCount: 0, looks: [] as { imageSrc: string }[] },
      { lookCount: 1, looks: [{ imageSrc: PHOTO }] },
      { lookCount: 2, looks: [{ imageSrc: PHOTO }, { imageSrc: "/looks/gallery-hour.webp" }] },
      {
        lookCount: 3,
        looks: [{ imageSrc: PHOTO }, { imageSrc: "/looks/gallery-hour.webp" }, { imageSrc: "/looks/city-cut.webp" }],
      },
    ];
    for (const variant of variants) {
      const card = await renderStoryCreatorCard({
        displayName: "Maya Chen",
        handle: "maya",
        lookCount: variant.lookCount,
        looks: variant.looks,
      });
      const meta = await sharp(card.body).metadata();
      assert.equal(meta.width, 1080, `creator ${variant.lookCount}`);
      assert.equal(meta.height, 1920, `creator ${variant.lookCount}`);
      assert.ok(card.body.length > 500);
    }
  });

  it("draws real glyphs: the wordmark crop differs from the same card with text removed", async () => {
    const region = { left: 430, top: 236, width: 220, height: 48 };
    const withText = await renderStoryLookCard({
      id: "look-1",
      title: "LOOKTAG",
      handle: "maya",
      pieces: [],
    });
    const blank = await renderStoryLookCard(
      { id: "look-1", title: "LOOKTAG", handle: "maya", pieces: [] },
      { omitText: true },
    );
    assert.ok(withText.body.length > 1000);
    assert.notDeepEqual(withText.body, blank.body);
    const ink = await darkPixels(withText.body, region);
    const empty = await darkPixels(blank.body, region);
    assert.ok(ink > empty + 40, `expected wordmark ink ${ink} to beat blank ${empty}`);

    const og = await renderCreatorOgCard({
      displayName: "Maya Chen",
      handle: "maya",
      lookCount: 3,
      looks: [],
    });
    const ogBlank = await renderCreatorOgCard(
      { displayName: "Maya Chen", handle: "maya", lookCount: 3, looks: [] },
      { omitText: true },
    );
    // No photos loaded resolves to the zero-look card, whose "Looktag" wordmark sits bottom-left.
    const ogRegion = { left: 64, top: 536, width: 120, height: 40 };
    const ogInk = await darkPixels(og.body, ogRegion);
    const ogEmpty = await darkPixels(ogBlank.body, ogRegion);
    assert.ok(ogInk > ogEmpty + 20, `expected OG wordmark ink ${ogInk} to beat blank ${ogEmpty}`);
  });

  it("rejects private, loopback and metadata image hosts and does not follow those redirects", async () => {
    assert.equal(await loadStoryImageBytes("https://127.0.0.1/secret.png"), null);
    assert.equal(await loadStoryImageBytes("https://169.254.169.254/latest/meta-data"), null);
    assert.equal(await loadStoryImageBytes("http://127.0.0.1/a.png"), null);
    assert.equal(await loadStoryImageBytes("https://metadata.google.internal/computeMetadata/v1/"), null);
    assert.equal(await loadStoryImageBytes("https://localhost/a.png"), null);

    const calls: string[] = [];
    const fetchImpl = (async (url: string | URL) => {
      const href = String(url);
      calls.push(href);
      return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secret.png" } });
    }) as typeof fetch;
    const bytes = await loadStoryImageBytes("https://cdn.example/look.png", {
      fetch: fetchImpl,
      lookup: async () => ["1.1.1.1"],
    });
    assert.equal(bytes, null);
    assert.deepEqual(calls, ["https://cdn.example/look.png"]);
  });
});
