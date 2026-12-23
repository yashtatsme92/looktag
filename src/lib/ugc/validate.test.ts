import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isSelfBlock,
  parseAdminReportPatch,
  parseAdminReportStatusFilter,
  parseBlockUserId,
  parseReportInput,
} from "./validate.ts";
import { createReportLimiter } from "./rate-limit.ts";

describe("ugc report validation", () => {
  it("accepts a look or user report with a known reason", () => {
    assert.deepEqual(
      parseReportInput({ target_type: "look", target_id: "look-1", reason: "spam", details: "  ads  " }),
      { targetType: "look", targetId: "look-1", reason: "spam", details: "ads" },
    );
    assert.deepEqual(
      parseReportInput({ targetType: "user", targetId: "user-b", reason: "harassment" }),
      { targetType: "user", targetId: "user-b", reason: "harassment", details: "" },
    );
  });

  it("rejects missing type, id, reason, and oversized details", () => {
    assert.equal(parseReportInput(null), null);
    assert.equal(parseReportInput({ target_type: "house", target_id: "look-1", reason: "spam" }), null);
    assert.equal(parseReportInput({ target_type: "look", target_id: "", reason: "spam" }), null);
    assert.equal(parseReportInput({ target_type: "look", target_id: "look-1", reason: "nope" }), null);
    assert.equal(
      parseReportInput({ target_type: "look", target_id: "look-1", reason: "spam", details: "x".repeat(1001) }),
      null,
    );
  });
});

describe("ugc block validation", () => {
  it("reads a user id from the path or body", () => {
    assert.equal(parseBlockUserId("user-b"), "user-b");
    assert.equal(parseBlockUserId({ userId: "user-b" }), "user-b");
    assert.equal(parseBlockUserId({ user_id: "  user-b  " }), "user-b");
    assert.equal(parseBlockUserId({}), null);
  });

  it("rejects a self-block", () => {
    assert.equal(isSelfBlock("user-a", "user-a"), true);
    assert.equal(isSelfBlock("user-a", "user-b"), false);
  });
});

describe("admin report patch validation", () => {
  it("accepts resolve or dismiss and optional hide", () => {
    assert.deepEqual(parseAdminReportPatch({ status: "resolved", hideLook: true }), {
      status: "resolved",
      hideLook: true,
    });
    assert.deepEqual(parseAdminReportPatch({ status: "dismissed" }), {
      status: "dismissed",
      hideLook: false,
    });
    assert.equal(parseAdminReportPatch({ status: "open" }), null);
  });

  it("defaults the queue filter to open", () => {
    assert.equal(parseAdminReportStatusFilter(undefined), "open");
    assert.equal(parseAdminReportStatusFilter("all"), "all");
    assert.equal(parseAdminReportStatusFilter("resolved"), "resolved");
    assert.equal(parseAdminReportStatusFilter("nope"), "open");
  });
});

describe("report rate limit", () => {
  it("allows 10 reports an hour and blocks the 11th", () => {
    const limiter = createReportLimiter();
    const at = Date.parse("2026-06-01T12:00:00.000Z");
    for (let n = 0; n < 10; n += 1) limiter.hit({ userId: "user-a", at });
    assert.deepEqual(limiter.check({ userId: "user-a", at }), { ok: false });
    assert.deepEqual(limiter.check({ userId: "user-b", at }), { ok: true });
  });
});
