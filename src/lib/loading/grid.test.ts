import assert from "node:assert/strict";
import { test } from "node:test";
import { followingSkeletonCount, getSkeletonGridColumns } from "./grid.ts";

test("skeleton grid column breakpoints match phone, tablet, and desktop", () => {
  for (const [width, columns] of [
    [390, 2],
    [834, 2],
    [1024, 3],
    [1194, 3],
    [1279, 3],
    [1280, 4],
    [1440, 4],
  ] as const) {
    assert.equal(getSkeletonGridColumns(width), columns, `${width}px viewport`);
  }
});

test("following skeletons match a known mix and stay empty when nothing is followed", () => {
  assert.equal(followingSkeletonCount(0), 0);
  assert.equal(followingSkeletonCount(-2), 0);
  assert.equal(followingSkeletonCount(Number.NaN), 0);
  assert.equal(followingSkeletonCount(1), 1);
  assert.equal(followingSkeletonCount(8), 8);
  assert.equal(followingSkeletonCount(8.9), 8);
});
