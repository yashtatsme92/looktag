import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashClaimToken, isClaimTokenShape, newClaimToken } from "./model.ts";
import { profileBatchPath, profileLabel, profileLinkDecision, profileMonogram, type BatchClaimRow } from "./batch.ts";

function row(partial: Partial<BatchClaimRow> & Pick<BatchClaimRow, "id">): BatchClaimRow {
  return {
    target_handle: "maya.verma",
    target_email: "maya@example.com",
    status: "valid",
    batch_id: null,
    ...partial,
  };
}

describe("profile link batch rules", () => {
  it("enables a link for 2–5 valid unbatched looks of one type", () => {
    const two = profileLinkDecision([row({ id: "a" }), row({ id: "b" })]);
    assert.equal(two.enabled, true);
    assert.deepEqual(two.claimIds, ["a", "b"]);
    assert.equal(two.open, false);
    assert.equal(two.email, "maya@example.com");
    const five = profileLinkDecision([1, 2, 3, 4, 5].map((n) => row({ id: `c${n}`, target_email: null })));
    assert.equal(five.enabled, true);
    assert.equal(five.open, true);
    assert.equal(five.claimIds.length, 5);
  });

  it("disables one look, six looks, mixed types, and already batched looks", () => {
    assert.equal(profileLinkDecision([row({ id: "a" })]).enabled, false);
    assert.match(profileLinkDecision([row({ id: "a" })]).reason, /2–5/);
    const six = profileLinkDecision([1, 2, 3, 4, 5, 6].map((n) => row({ id: `c${n}` })));
    assert.equal(six.enabled, false);
    assert.match(six.reason, /2–5/);
    const mixed = profileLinkDecision([
      row({ id: "a", target_email: "a@example.com" }),
      row({ id: "b", target_email: null }),
    ]);
    assert.equal(mixed.enabled, false);
    assert.match(mixed.reason, /claim type/);
    const emails = profileLinkDecision([
      row({ id: "a", target_email: "a@example.com" }),
      row({ id: "b", target_email: "b@example.com" }),
    ]);
    assert.equal(emails.enabled, false);
    const batched = profileLinkDecision([
      row({ id: "a", batch_id: "batch-1" }),
      row({ id: "b", batch_id: "batch-1" }),
    ]);
    assert.equal(batched.enabled, false);
    assert.match(batched.reason, /already have a profile link/);
    const used = profileLinkDecision([
      row({ id: "a", status: "used" }),
      row({ id: "b", status: "expired" }),
      row({ id: "c", status: "revoked" }),
    ]);
    assert.equal(used.enabled, false);
  });

  it("ignores ineligible rows when 2–5 valid unbatched looks remain", () => {
    const decision = profileLinkDecision([
      row({ id: "a" }),
      row({ id: "b" }),
      row({ id: "c", status: "used" }),
      row({ id: "d", batch_id: "old" }),
    ]);
    assert.equal(decision.enabled, true);
    assert.deepEqual(decision.claimIds, ["a", "b"]);
  });

  it("stores only a hash of the profile token and keeps the public path", () => {
    const token = newClaimToken();
    assert.equal(isClaimTokenShape(token), true);
    const hash = hashClaimToken(token);
    assert.equal(hash.length, 64);
    assert.notEqual(hash, token);
    assert.equal(hash.includes(token), false);
    assert.equal(profileBatchPath(token), `/preview/profile/${token}`);
  });

  it("builds a square monogram and a label without counts", () => {
    assert.equal(profileMonogram("maya.verma"), "MV");
    assert.equal(profileMonogram("@ada"), "AD");
    assert.equal(profileLabel("maya.verma"), "Maya Verma");
    assert.equal(profileLabel("@ada"), "Ada");
  });
});
