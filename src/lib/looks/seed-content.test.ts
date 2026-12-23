import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bootLooksForFlag,
  filterPublicLooks,
  isDemoLookId,
  isHiddenSeedCreator,
  isPublicDemoLook,
} from "./seed-content.ts";
import type { Look } from "./types.ts";

function look(id: string, userId: string): Look {
  return {
    id,
    userId,
    title: id,
    caption: "",
    creator: "You",
    imageSrc: "/looks/sunday-coat.webp",
    createdAt: 1,
    updatedAt: 1,
    tags: [],
  };
}

const seedLook = look("seed-sunday-coat", "seed-maya-chen");
const houseLook = look("house-noir-column", "label-atelier-noir");
const realLook = look("live-look", "user-ada");
const bundled = [seedLook, houseLook];

describe("seed content filters", () => {
  it("recognises seed looks, House demo looks, and seed creators", () => {
    assert.equal(isDemoLookId("seed-sunday-coat"), true);
    assert.equal(isDemoLookId("house-noir-column"), true);
    assert.equal(isDemoLookId("live-look"), false);
    assert.equal(isPublicDemoLook(seedLook), true);
    assert.equal(isPublicDemoLook(houseLook), true);
    assert.equal(isPublicDemoLook(realLook), false);
    assert.equal(isHiddenSeedCreator("seed-maya-chen"), true);
    assert.equal(isHiddenSeedCreator("editorial", "editorial2"), true);
    assert.equal(isHiddenSeedCreator("user-ada", "ada"), false);
  });

  it("hides seed and House looks when the flag is off and restores them when on", () => {
    assert.deepEqual(
      filterPublicLooks([seedLook, houseLook, realLook], false).map((item) => item.id),
      ["live-look"],
    );
    assert.deepEqual(
      filterPublicLooks([seedLook, houseLook, realLook], true).map((item) => item.id),
      ["seed-sunday-coat", "house-noir-column", "live-look"],
    );
  });

  it("never boots bundled seed or House looks while the flag is off", () => {
    assert.deepEqual(bootLooksForFlag(false, bundled), []);
    assert.deepEqual(
      bootLooksForFlag(true, bundled).map((item) => item.id),
      ["seed-sunday-coat", "house-noir-column"],
    );
  });
});
