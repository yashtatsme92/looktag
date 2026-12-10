import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { SEED_LOOKS } from "./seed.ts";
import {
  SEED_COLLECTIONS,
  SEED_LABEL_LOOKS,
  SEED_LABELS,
  SEED_STYLES,
} from "../labels/seed.ts";

const ROOT = join(import.meta.dirname, "../../..");
const PUBLIC = join(ROOT, "public");
const IMAGE_PATH = /^\/[^?#]*\.(?:jpe?g|png|webp|avif|gif)$/i;

/**
 * Walks a seed value and records every string that looks like a local image
 * path, together with where it was found (e.g. "SEED_STYLES[3].images[1]").
 */
function collectImagePaths(value: unknown, where: string, out: Map<string, string[]>): void {
  if (typeof value === "string") {
    if (IMAGE_PATH.test(value)) {
      const places = out.get(value) ?? [];
      places.push(where);
      out.set(value, places);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectImagePaths(item, where + "[" + index + "]", out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectImagePaths(item, where + "." + key, out);
    }
  }
}

function seedImagePaths(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const sources: Array<[string, unknown]> = [
    ["SEED_LOOKS", SEED_LOOKS],
    ["SEED_LABELS", SEED_LABELS],
    ["SEED_COLLECTIONS", SEED_COLLECTIONS],
    ["SEED_STYLES", SEED_STYLES],
    ["SEED_LABEL_LOOKS", SEED_LABEL_LOOKS],
  ];
  for (const [name, data] of sources) collectImagePaths(data, name, out);
  return out;
}

describe("seed image paths", () => {
  it("every image path in the seed data exists under public/ and is .webp", () => {
    const paths = seedImagePaths();
    assert.ok(paths.size > 0, "no image paths found in the seed data");

    const notWebp: string[] = [];
    const missing: string[] = [];
    for (const [src, places] of paths) {
      const label = src + " (" + places.slice(0, 3).join(", ") + ")";
      if (!src.endsWith(".webp")) notWebp.push(label);
      const file = join(PUBLIC, src.slice(1));
      if (!existsSync(file) || !statSync(file).isFile()) missing.push(label);
    }

    assert.deepEqual(notWebp, [], "seed image paths that are not .webp:\n" + notWebp.join("\n"));
    assert.deepEqual(missing, [], "seed image paths with no file under public/:\n" + missing.join("\n"));
  });
});
