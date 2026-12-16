import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { adminClaimUrl, parseAdminClaimInput, parseCleanupInput } from "./admin-input.ts";

const input = {
  title: "Coat",
  handle: "creator",
  email: "creator@example.com",
  sourceUrl: "https://example.com/post",
  pieces: [{ x: 75, y: 25, name: "Coat", url: "https://example.com/coat" }],
};

describe("admin claim input", () => {
  it("accepts percentage pin positions and rejects out-of-range values", () => {
    assert.equal(parseAdminClaimInput(input).pieces[0].x, 75);
    for (const x of [-1, 101]) {
      assert.throws(() => parseAdminClaimInput({ ...input, pieces: [{ ...input.pieces[0], x }] }));
    }
  });

  it("accepts an open claim without email and rejects email plus open", () => {
    const { email: _email, ...rest } = input;
    assert.equal(parseAdminClaimInput({ ...rest, open: true }).open, true);
    assert.equal(parseAdminClaimInput({ ...rest, email: "", open: true }).open, true);
    assert.throws(() => parseAdminClaimInput({ ...input, open: true }));
    assert.throws(() => parseAdminClaimInput(rest));
  });

  it("rejects unsafe URLs and requires an explicit boolean for cleanup", () => {
    assert.throws(() => parseAdminClaimInput({ ...input, sourceUrl: "javascript:alert(1)" }));
    assert.throws(() => parseAdminClaimInput({ ...input, pieces: [{ ...input.pieces[0], url: "javascript:alert(1)" }] }));
    assert.deepEqual(parseCleanupInput({}), { apply: false });
    assert.deepEqual(parseCleanupInput({ apply: true }), { apply: true });
    assert.throws(() => parseCleanupInput({ apply: "true" }));
  });

  it("builds links only from a configured HTTP(S) app origin", () => {
    assert.equal(adminClaimUrl("abc", "https://app.example/base"), "https://app.example/preview/abc");
    assert.throws(() => adminClaimUrl("abc", "javascript:alert(1)"));
  });
});
