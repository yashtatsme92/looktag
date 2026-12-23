import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CREATOR_OG_CACHE_CONTROL } from "../../lib/og/creator-card.ts";
import { handleCreatorOg, type CreatorOgHttpDeps, type CreatorOgRecord } from "./og-creator.ts";

const maya: CreatorOgRecord = {
  displayName: "Maya Chen",
  handle: "maya-chen",
  lookCount: 3,
  looks: [{ imageSrc: "/looks/sunday-coat.webp" }],
};

function deps(overrides: Partial<CreatorOgHttpDeps> = {}): CreatorOgHttpDeps {
  return {
    loadCreator: async (handle) => (handle.replace(/\.png$/i, "") === "maya-chen" ? maya : null),
    renderCard: async () => ({
      body: Buffer.from("png-bytes-for-maya"),
      contentType: "image/png",
      etag: '"maya-etag"',
    }),
    fallbackCard: async () => ({
      body: Buffer.from("og-jpg-fallback"),
      contentType: "image/jpeg",
      etag: '"og-fallback"',
    }),
    ...overrides,
  };
}

describe("GET /og/creator/$handle.png", () => {
  it("returns a cached PNG with ETag for a public creator", async () => {
    const response = await handleCreatorOg(
      new Request("https://looktag.example/og/creator/maya-chen.png"),
      "maya-chen",
      deps(),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("cache-control"), CREATOR_OG_CACHE_CONTROL);
    assert.equal(response.headers.get("etag"), '"maya-etag"');
    assert.equal(Buffer.from(await response.arrayBuffer()).toString(), "png-bytes-for-maya");
  });

  it("returns 304 when If-None-Match matches the ETag", async () => {
    const response = await handleCreatorOg(
      new Request("https://looktag.example/og/creator/maya-chen.png", {
        headers: { "if-none-match": '"maya-etag"' },
      }),
      "maya-chen",
      deps(),
    );
    assert.equal(response.status, 304);
    assert.equal(response.headers.get("etag"), '"maya-etag"');
    assert.equal(await response.text(), "");
  });

  it("returns 404 for unknown or disabled handles", async () => {
    const unknown = await handleCreatorOg(
      new Request("https://looktag.example/og/creator/nobody.png"),
      "nobody",
      deps(),
    );
    assert.equal(unknown.status, 404);
    const disabled = await handleCreatorOg(
      new Request("https://looktag.example/og/creator/gone.png"),
      "gone",
      deps({ loadCreator: async () => null }),
    );
    assert.equal(disabled.status, 404);
    assert.equal(disabled.headers.get("cache-control"), "private, no-store");
  });

  it("falls back to /og.jpg when card rendering fails", async () => {
    const response = await handleCreatorOg(
      new Request("https://looktag.example/og/creator/maya-chen.png"),
      "maya-chen",
      deps({
        renderCard: async () => {
          throw new Error("sharp failed");
        },
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(Buffer.from(await response.arrayBuffer()).toString(), "og-jpg-fallback");
  });
});
