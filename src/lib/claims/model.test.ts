import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLAIM_CODE_MAX_ATTEMPTS,
  claimCodeRequired,
  claimEmailDetail,
  normalizeClaimEmail,
  openClaimCodeRequired,
  claimStatus,
  hashClaimCode,
  hashClaimToken,
  isClaimTokenShape,
  maskEmail,
  newClaimCode,
  newClaimToken,
  normalizeClaimCode,
} from "./model.ts";

describe("creator claim model", () => {
  it("creates random tokens with the required shape and hashes them", () => {
    const token = newClaimToken();
    assert.equal(isClaimTokenShape(token), true);
    assert.equal(token.length, 43);
    assert.equal(hashClaimToken(token).length, 64);
    assert.notEqual(hashClaimToken(token), token);
    assert.equal(isClaimTokenShape("not-a-token"), false);
  });

  it("keeps codes six digits, including leading zeroes, and binds their hash", () => {
    const code = newClaimCode();
    assert.match(code, /^\d{6}$/);
    assert.equal(normalizeClaimCode(" 001 234 "), "001234");
    assert.equal(normalizeClaimCode("12345"), null);
    assert.notEqual(hashClaimCode("claim-a", "user-a", "123456"), hashClaimCode("claim-b", "user-a", "123456"));
    assert.equal(CLAIM_CODE_MAX_ATTEMPTS, 5);
  });

  it("requires a code unless a matching Google or Apple email is verified", () => {
    const common = { email: "Creator@Example.com", emailVerified: true, targetEmail: "creator@example.com" };
    assert.equal(claimCodeRequired({ ...common, providers: ["google"] }), false);
    assert.equal(claimCodeRequired({ ...common, providers: ["apple"] }), false);
    assert.equal(claimCodeRequired({ ...common, providers: ["credential"] }), true);
    assert.equal(claimCodeRequired({ ...common, providers: ["google"], emailVerified: false }), true);
    assert.equal(claimCodeRequired({ ...common, email: "other@example.com", providers: ["google"] }), true);
  });

  it("uses one neutral status precedence and masks email addresses", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    assert.equal(claimStatus(null, now), "unknown");
    assert.equal(claimStatus({ expires_at: now + 1, used_at: null, revoked_at: null }, now), "valid");
    assert.equal(claimStatus({ expires_at: now, used_at: null, revoked_at: null }, now), "expired");
    assert.equal(claimStatus({ expires_at: now, used_at: now, revoked_at: null }, now), "used");
    assert.equal(claimStatus({ expires_at: now, used_at: now, revoked_at: now }, now), "revoked");
    assert.equal(maskEmail("ada@example.com"), "a***@e***.com");
  });

  it("open claims skip the code only for a provider-verified account email", () => {
    assert.equal(openClaimCodeRequired({ email: "a@example.com", emailVerified: true, providers: ["google"] }), false);
    assert.equal(openClaimCodeRequired({ email: "a@example.com", emailVerified: true, providers: ["apple"] }), false);
    assert.equal(openClaimCodeRequired({ email: "a@example.com", emailVerified: false, providers: ["google"] }), true);
    assert.equal(openClaimCodeRequired({ email: "a@example.com", emailVerified: true, providers: ["credential"] }), true);
    assert.equal(openClaimCodeRequired({ email: "", emailVerified: true, providers: ["google"] }), true);
  });

  it("normalizes entered emails and hashes them for per-email limits", () => {
    assert.equal(normalizeClaimEmail("  Ada@Example.COM "), "ada@example.com");
    assert.equal(normalizeClaimEmail("nope"), null);
    assert.equal(normalizeClaimEmail(42), null);
    assert.equal(claimEmailDetail("Ada@Example.com"), claimEmailDetail("ada@example.com"));
    assert.match(claimEmailDetail("ada@example.com"), /^email:[0-9a-f]{64}$/);
  });
});
