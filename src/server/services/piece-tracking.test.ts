import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newPieceVisitorIdentity, readPieceVisitorIdentity, validPieceEventInput } from "./piece-tracking.ts";

describe("piece tracking", () => {
  it("uses a signed first-party identity for view deduplication", () => {
    const identity = newPieceVisitorIdentity();
    assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.token}`), identity.id);
    assert.equal(readPieceVisitorIdentity(`lt_piece_visitor=${identity.id}.${"A".repeat(43)}`), null);
    assert.equal(readPieceVisitorIdentity(null), null);
  });

  it("accepts view events without trusting a client-supplied visitor id", () => {
    assert.equal(validPieceEventInput({ lookId: "look-1", pieceIds: ["piece-1"], event: "view" }), true);
    assert.equal(validPieceEventInput({ lookId: "look-1", pieceIds: ["piece-1"], event: "view", visitorId: "../" }), false);
  });
});
