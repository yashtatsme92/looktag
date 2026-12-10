import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { FEED_MANIFEST } from "./feed-manifest.ts";
import { feedEntryFor, feedSrcSet, largestSource } from "./feed-image.ts";

const ROOT = join(import.meta.dirname, "../../..");
const LIMIT = 120_000;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

describe("feed images", () => {
  it("maps a seed photo to avif, webp and jpeg srcsets", () => {
    const entry = feedEntryFor("/looks/sunday-coat.webp");
    assert.ok(entry);
    assert.match(feedSrcSet(entry.avif), /480w/);
    assert.match(feedSrcSet(entry.webp), /w$/);
    assert.ok(largestSource(entry.jpeg));
    assert.equal(feedEntryFor("/looks/missing.jpg"), null);
    assert.equal(feedEntryFor("https://example.com/a.jpg"), null);
    assert.equal(feedEntryFor("/looks/../etc/passwd"), null);
  });

  it("keeps every card derivative at or under 120KB and covers every seed image", () => {
    const originals = walk(join(ROOT, "public/looks")).filter(
      (path) => /\.(jpg|webp)$/.test(path) && !path.includes(`${join("looks", "feed")}`),
    );
    assert.ok(originals.length > 30);
    for (const path of originals) {
      const src = "/looks/" + path.slice(join(ROOT, "public/looks").length + 1).split("\\").join("/");
      const entry = FEED_MANIFEST[src];
      assert.ok(entry, `missing feed entry for ${src}`);
      for (const source of [...entry.avif, ...entry.webp, ...entry.jpeg]) {
        const file = join(ROOT, "public", source.url.slice(1));
        const size = statSync(file).size;
        assert.ok(size > 0 && size <= LIMIT, `${source.url} is ${size} bytes`);
        assert.equal(readFileSync(file).length, size);
      }
    }
  });

  it("keeps optimized seed photos small and preserves their original aspect ratios", async () => {
    const originals = walk(join(ROOT, "public/looks")).filter(
      (path) => path.endsWith(".webp") && !path.includes(`${join("looks", "feed")}`),
    );
    assert.equal(originals.length, 108);
    for (const path of originals) {
      const { format, width, height } = await sharp(path).metadata();
      assert.equal(format, "webp");
      assert.ok(statSync(path).size <= 200_000, `${path} exceeds 200KB`);
      assert.ok(width === 900 || width === 864, `${path} has unexpected width ${width}`);
      if (path.includes(`${join("looks", "houses")}`)) {
        assert.equal(width! * 4, height! * 3, path);
      } else {
        assert.equal(width! * 3, height! * 2, path);
      }
    }
  });
});
