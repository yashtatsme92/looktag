import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatProfileCount, profileCountLabel } from "./stats.ts";

describe("profile stats", () => {
  it("formats exact and abbreviated counts", () => {
    for (const [count, expected] of [
      [0, "0"], [1, "1"], [999, "999"], [1234, "1,234"], [9999, "9,999"],
      [10000, "10k"], [12400, "12.4k"], [999950, "1M"], [1234567, "1.2M"],
    ] as const) {
      assert.equal(formatProfileCount(count), expected);
    }
  });

  it("uses singular only for one", () => {
    for (const label of ["look", "line", "follower"] as const) {
      assert.equal(profileCountLabel(1, label), label);
      assert.equal(profileCountLabel(0, label), `${label}s`);
      assert.equal(profileCountLabel(2, label), `${label}s`);
    }
  });
});
