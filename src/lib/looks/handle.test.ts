import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { emptySelfProfile, makeHandle, parseHandle, suggestHandle } from "./handle.ts";

describe("makeHandle", () => {
  it("builds a readable handle without embedding an id", () => {
    assert.equal(makeHandle("Test Creator", "userXX99ab"), "testcreator");
  });

  it("falls back when the name is empty", () => {
    const handle = makeHandle("   ", "abc123");
    assert.equal(handle, "creator");
    assert.equal(makeHandle("person@example.com", "abc123"), "creator");
  });
});

describe("suggestHandle", () => {
  it("slugs a name without a user suffix", () => {
    assert.equal(suggestHandle("Ada Lovelace"), "ada-lovelace");
  });
});

describe("parseHandle", () => {
  it("accepts a simple handle", () => {
    const parsed = parseHandle("@Ada-Looks");
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.value, "ada-looks");
  });

  it("rejects reserved names", () => {
    assert.equal(parseHandle("login").ok, false);
    assert.equal(parseHandle("you").ok, false);
  });

  it("enforces symbols, length and impersonation rules", () => {
    for (const handle of ["ab", "1abc", "abc-", "ab..cd", "support", "s.u.p.p.o.r.t", "f_u_c_k"]) {
      assert.equal(parseHandle(handle).ok, false, handle);
    }
    for (const handle of ["ada.looks", "ada_looks", "ada-looks"]) {
      assert.equal(parseHandle(handle).ok, true, handle);
    }
  });
});

describe("emptySelfProfile", () => {
  it("lets a new account open You before they publish a look", () => {
    const profile = emptySelfProfile({ userId: "user-1", displayName: "Ada", city: "Lisbon" });
    assert.equal(profile.creator.userId, "user-1");
    assert.equal(profile.creator.looks, 0);
    assert.equal(profile.looks.length, 0);
    assert.ok(profile.creator.handle.includes("ada"));
    assert.equal(profile.creator.city, "Lisbon");
    assert.equal(profile.creator.bio, "");
  });
});
