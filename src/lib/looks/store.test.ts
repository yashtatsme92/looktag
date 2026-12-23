import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { bootLooksForFlag } from "./seed-content.ts";
import { applyLooks, looksAfterRefresh } from "./store-sync.ts";
import type { Look } from "./types.ts";

function look(id: string, createdAt: number): Look {
  return {
    id,
    userId: "u",
    title: id,
    caption: "",
    creator: "You",
    imageSrc: "/looks/sunday-coat.webp",
    createdAt,
    updatedAt: createdAt,
    tags: [],
  };
}

const bundledSeed = look("seed-sunday-coat", 1);
const bundledHouse = look("house-noir-column", 2);
const serverLook = look("live-look", 3);

describe("looks store server sync", () => {
  it("applyLooks drops bundled looks the server did not return", () => {
    const next = applyLooks([serverLook]);
    assert.deepEqual(
      next.map((item) => item.id),
      ["live-look"],
    );
    assert.equal(
      next.some((item) => item.id === bundledSeed.id || item.id === bundledHouse.id),
      false,
    );
  });

  it("applyLooks replaces the store with an empty server list", () => {
    assert.deepEqual(applyLooks([]), []);
  });

  it("refresh never re-adds bundled looks", () => {
    const afterServer = applyLooks([serverLook]);
    const afterEmptyRefresh = looksAfterRefresh([], afterServer);
    assert.deepEqual(
      afterEmptyRefresh.map((item) => item.id),
      ["live-look"],
    );
    assert.equal(
      afterEmptyRefresh.some((item) => item.id === bundledSeed.id || item.id === bundledHouse.id),
      false,
    );

    const afterPartialRefresh = looksAfterRefresh([serverLook], [bundledSeed, bundledHouse, serverLook]);
    assert.deepEqual(
      afterPartialRefresh.map((item) => item.id),
      ["live-look"],
    );
  });

  it("hydrate and refresh wire the store to the server list helpers", async () => {
    const source = await readFile(new URL("./store.ts", import.meta.url), "utf8");
    assert.match(source, /looks: applyLooks\(looks\)/);
    assert.match(source, /looksAfterRefresh\(looks, get\(\)\.looks\)/);
    assert.doesNotMatch(source, /applyLooks\(looks, state\.looks\)/);
    assert.match(source, /looks: \[\]/);
    assert.match(source, /bootLooksForFlag\(enabled, FALLBACK_LOOKS\)/);
    const refreshBlock = source.slice(source.indexOf("refresh:"), source.indexOf("addLook:"));
    assert.doesNotMatch(refreshBlock, /FALLBACK_LOOKS/);
  });

  it("store boot uses bundled looks only when seed content is on", () => {
    const bundled = [bundledSeed, bundledHouse];
    assert.deepEqual(bootLooksForFlag(false, bundled), []);
    assert.deepEqual(
      bootLooksForFlag(true, bundled).map((item) => item.id),
      ["seed-sunday-coat", "house-noir-column"],
    );
  });
});
