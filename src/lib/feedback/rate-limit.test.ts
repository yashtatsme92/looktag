import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFeedbackLimiter } from "./rate-limit.ts";

const AT = Date.parse("2026-06-01T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

describe("feedback rate limit", () => {
  it("allows 5 an hour for a user and blocks the 6th", () => {
    const limiter = createFeedbackLimiter();
    for (let n = 0; n < 5; n += 1) limiter.hit({ userId: "user-a", ip: "203.0.113.9", at: AT });
    const blocked = limiter.check({ userId: "user-a", ip: "203.0.113.9", at: AT });
    assert.deepEqual(blocked, { ok: false, reason: "hour" });
    const other = limiter.check({ userId: "user-b", ip: "203.0.113.9", at: AT });
    assert.deepEqual(other, { ok: true });
    assert.equal(JSON.stringify(limiter).includes("203.0.113.9"), false);
  });

  it("allows 5 an hour for a guest ip", () => {
    const limiter = createFeedbackLimiter();
    for (let n = 0; n < 5; n += 1) limiter.hit({ userId: null, ip: "203.0.113.10", at: AT });
    assert.deepEqual(limiter.check({ userId: null, ip: "203.0.113.10", at: AT }), { ok: false, reason: "hour" });
    assert.deepEqual(limiter.check({ userId: null, ip: "203.0.113.11", at: AT }), { ok: true });
  });

  it("blocks the 21st send in a day for one ip", () => {
    const limiter = createFeedbackLimiter();
    for (let hour = 0; hour < 4; hour += 1) {
      const at = AT + hour * HOUR;
      for (let n = 0; n < 5; n += 1) limiter.hit({ userId: null, ip: "203.0.113.12", at });
    }
    assert.deepEqual(limiter.check({ userId: null, ip: "203.0.113.12", at: AT + 4 * HOUR }), {
      ok: false,
      reason: "day",
    });
  });

  it("warns once when the global daily cap is reached", () => {
    const limiter = createFeedbackLimiter();
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (message?: unknown) => {
      warnings.push(String(message));
    };
    try {
      for (let n = 0; n < 200; n += 1) limiter.hit({ userId: null, ip: `198.51.100.${n}`, at: AT });
    } finally {
      console.warn = original;
    }
    assert.deepEqual(warnings, ["[looktag] feedback global daily cap reached"]);
    assert.deepEqual(limiter.check({ userId: null, ip: "198.51.100.250", at: AT }), { ok: false, reason: "global" });
    assert.equal(warnings.length, 1);
  });
});
