import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newPieceVisitorIdentity, pieceTrackingEnabled, readPieceVisitorIdentity, validPieceEventInput } from "./piece-tracking.ts";
import { createPieceEventLimiter } from "./piece-event-rate-limit.ts";
import { allowNativeNonceIssue } from "../../lib/auth/native-nonce.ts";

describe("piece tracking", () => {
  it("uses a signed first-party identity for view deduplication", () => {
    const identity = newPieceVisitorIdentity();
    assert.ok(identity);
    assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.token}`), identity.id);
    assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.id}.${"A".repeat(43)}`), null);
    assert.equal(readPieceVisitorIdentity(null), null);
  });

  it("uses only the dedicated secret and disables tracking without it in production", () => {
    const previous = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      process.env.BETTER_AUTH_SECRET = "auth-secret-only";
      delete process.env.PIECE_VISITOR_SECRET;
      assert.equal(pieceTrackingEnabled(), false);
      assert.equal(newPieceVisitorIdentity(), null);
      assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${"A".repeat(43)}.${"A".repeat(43)}`), null);
      process.env.PIECE_VISITOR_SECRET = "dedicated-secret";
      const identity = newPieceVisitorIdentity();
      assert.ok(identity);
      assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.token}`), identity.id);
      process.env.PIECE_VISITOR_SECRET = "another-secret";
      assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.token}`), null);
    } finally {
      for (const key of ["NODE_ENV", "BETTER_AUTH_SECRET", "PIECE_VISITOR_SECRET"] as const) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    }
  });

  it("limits piece events independently and expires and bounds client windows", () => {
    const limiter = createPieceEventLimiter(2, 1000, 2);
    const nativeStore = new Map<string, number[]>();
    assert.equal(limiter.allow("client", 0), true);
    assert.equal(limiter.allow("client", 1), true);
    assert.equal(limiter.allow("client", 2), false);
    assert.equal(allowNativeNonceIssue("client", 2, 1, 1000, nativeStore), true);
    assert.equal(allowNativeNonceIssue("client", 3, 1, 1000, nativeStore), false);
    assert.equal(limiter.allow("other", 3), true);
    assert.equal(limiter.allow("third", 4), true);
    assert.equal(limiter.allow("client", 5), true);
    assert.equal(limiter.allow("client", 1005), true);
  });

  it("accepts view events without trusting a client-supplied visitor id", () => {
    assert.equal(validPieceEventInput({ lookId: "look-1", pieceIds: ["piece-1"], event: "view" }), true);
    assert.equal(validPieceEventInput({ lookId: "look-1", pieceIds: ["piece-1"], event: "view", visitorId: "../" }), false);
  });
});
