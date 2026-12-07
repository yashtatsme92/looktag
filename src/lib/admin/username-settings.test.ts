import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseUsernameCooldown } from "./username-settings.ts";

describe("username cooldown input", () => {
  it("accepts whole days in the supported range", () => {
    assert.equal(parseUsernameCooldown("0"), 0);
    assert.equal(parseUsernameCooldown(" 30 "), 30);
    assert.equal(parseUsernameCooldown("90"), 90);
  });

  it("rejects empty, fractional, negative and out-of-range values", () => {
    for (const value of ["", " ", "-1", "1.5", "91", "1e1", "Infinity"]) {
      assert.equal(parseUsernameCooldown(value), null);
    }
  });
});
