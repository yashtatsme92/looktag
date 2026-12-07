import assert from "node:assert/strict";
import { test } from "node:test";
import { createProgressReporter, progressNow } from "./progress.ts";

test("progressNow clamps to a whole percent", () => {
  assert.equal(progressNow(0), 0);
  assert.equal(progressNow(12.4), 12);
  assert.equal(progressNow(100), 100);
  assert.equal(progressNow(-4), 0);
  assert.equal(progressNow(140), 100);
  assert.equal(progressNow(Number.NaN), 0);
});

test("progress reports stay monotonic from 0 to 100", () => {
  const seen: number[] = [];
  const report = createProgressReporter((value) => seen.push(value));
  report(0);
  report(10);
  report(4);
  report(80);
  report(80);
  report(100);
  assert.deepEqual(seen, [0, 10, 80, 100]);
});
