import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CREATOR_OG_CACHE_CONTROL } from "../../lib/og/creator-card.ts";
import { createStoryRenderLimiter } from "../../lib/og/story-limit.ts";
import type { StoryCreatorCardInput, StoryLookCardInput } from "../../lib/og/story-card.ts";
import {
  handleStoryCard,
  handleStoryCreator,
  handleStoryLook,
  storyPngStem,
  storySuffixMiss,
  type StoryCacheEntry,
} from "./story-card.ts";

function png(label: string) {
  const body = Buffer.from(`png-${label}`);
  return { body, contentType: "image/png" as const, etag: `"${label}"` };
}

describe("story card HTTP", () => {
  it("requires a .png suffix", () => {
    assert.equal(storyPngStem("sunday-coat"), null);
    assert.equal(storyPngStem("sunday-coat.jpg"), null);
    assert.equal(storyPngStem("maya.png"), "maya");
    assert.equal(storyPngStem("Maya.PNG"), "Maya");
    const missing = storySuffixMiss();
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get("cache-control"), "private, no-store");
    assert.equal(missing.headers.get("x-robots-tag"), "noindex");
  });

  it("returns 200, 304, 404, 429 and 503 with the story cache headers", async () => {
    const cache = new Map<string, StoryCacheEntry>();
    const limiter = createStoryRenderLimiter(1, 60_000);
    let renders = 0;
    const look: StoryLookCardInput & { imageSrc: string } = {
      id: "look-1",
      title: "Sunday Coat",
      handle: "maya",
      pieces: [{ brand: "COS", name: "Coat" }],
      imageSrc: "/looks/sunday-coat.webp",
    };
    const deps = {
      load: async () => look,
      cacheKey: () => "look-1",
      render: async () => {
        renders += 1;
        return png("look");
      },
      limiter,
      cache,
      clientIp: "203.0.113.8",
      now: 1_000,
    };

    const ok = await handleStoryLook(new Request("http://local/story/look/look-1.png"), "look-1", deps);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("content-type"), "image/png");
    assert.equal(ok.headers.get("cache-control"), CREATOR_OG_CACHE_CONTROL);
    assert.equal(ok.headers.get("etag"), '"look"');
    assert.equal(ok.headers.get("x-robots-tag"), "noindex");
    assert.equal(renders, 1);

    const cached = await handleStoryCard(new Request("http://local/story/look/look-1.png", {
      headers: { "if-none-match": '"look"' },
    }), deps);
    assert.equal(cached.status, 304);
    assert.equal(cached.headers.get("etag"), '"look"');
    assert.equal(renders, 1);

    cache.clear();
    const limited = await handleStoryCard(new Request("http://local/story/look/look-1.png"), {
      ...deps,
      now: 2_000,
    });
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get("retry-after") ?? "", /^[1-9]/);
    assert.equal(limited.headers.get("cache-control"), "private, no-store");
    assert.equal(renders, 1);

    const missing = await handleStoryCreator(new Request("http://local/story/creator/nope.png"), "nope", {
      load: async () => null,
      cacheKey: (creator: StoryCreatorCardInput) => creator.handle,
      render: async () => png("nope"),
      limiter: createStoryRenderLimiter(5, 60_000),
      cache: new Map(),
      clientIp: "203.0.113.9",
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get("cache-control"), "private, no-store");
    assert.equal(missing.headers.get("x-robots-tag"), "noindex");

    const down = await handleStoryCard(new Request("http://local/story/creator/maya.png"), {
      load: async () => ({ displayName: "Maya", handle: "maya", lookCount: 0, looks: [] }),
      cacheKey: () => "maya",
      render: async () => {
        throw new Error("render failed");
      },
      limiter: createStoryRenderLimiter(5, 60_000),
      cache: new Map(),
      clientIp: "203.0.113.10",
    });
    assert.equal(down.status, 503);
    assert.equal(down.headers.get("cache-control"), "private, no-store");
    assert.equal(await down.text(), "Couldn't prepare the Story card");
  });
});
