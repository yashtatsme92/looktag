import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { describe, it } from "node:test";
import { decodeLookCursor, encodeLookCursor, InvalidLookCursorError } from "./look-cursor.ts";

describe("look cursor", () => {
  it("round trips the sort key and id", () => {
    const cursor = { createdAt: 1_700_000_000_000, id: "seed-sunday-coat" };
    assert.deepEqual(decodeLookCursor(encodeLookCursor(cursor)), cursor);
  });

  it("rejects a tampered cursor", () => {
    const token = encodeLookCursor({ createdAt: 10, id: "look-1" });
    assert.throws(() => decodeLookCursor(`${token}x`), InvalidLookCursorError);
    assert.throws(() => decodeLookCursor("not-a-cursor"), InvalidLookCursorError);
    assert.throws(() => decodeLookCursor("@@@"), InvalidLookCursorError);
  });

  it("rejects the wrong JSON types", () => {
    const badCreatedAt = Buffer.from(JSON.stringify({ createdAt: "10", id: "look-1" }), "utf8").toString("base64url");
    const badId = Buffer.from(JSON.stringify({ createdAt: 10, id: 12 }), "utf8").toString("base64url");
    assert.throws(() => decodeLookCursor(badCreatedAt), InvalidLookCursorError);
    assert.throws(() => decodeLookCursor(badId), InvalidLookCursorError);
  });
});
