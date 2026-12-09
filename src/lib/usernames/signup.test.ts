import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isEmailSignupPath, signupUsernameFromBody, usernameDbFailure } from "./signup.ts";

describe("signupUsernameFromBody", () => {
  it("requires a username", () => {
    assert.deepEqual(signupUsernameFromBody({ email: "a@b.co" }), { ok: false, code: "USERNAME_REQUIRED", message: "Pick a username." });
    assert.equal(signupUsernameFromBody({ username: " @ " }).ok, false);
  });
  it("applies the picker rules", () => {
    for (const bad of ["ab", "a--b", "1abc", "looks", "l.o.o.k.s", "Elena Vogt"]) {
      assert.equal(signupUsernameFromBody({ username: bad }).ok, false, bad);
    }
    assert.deepEqual(signupUsernameFromBody({ username: "@Elena-Vogt" }), { ok: true, value: "elena-vogt" });
    assert.deepEqual(signupUsernameFromBody({ handle: "nadia" }), { ok: true, value: "nadia" });
  });
});

describe("usernameDbFailure", () => {
  it("maps database errors to public copy", () => {
    assert.equal(usernameDbFailure(new Error("username_taken"))?.code, "USERNAME_TAKEN");
    assert.equal(usernameDbFailure(new Error("duplicate key value"))?.code, "USERNAME_TAKEN");
    assert.equal(usernameDbFailure(new Error("username_invalid"))?.code, "USERNAME_INVALID");
    assert.equal(usernameDbFailure(new Error("username_required"))?.code, "USERNAME_REQUIRED");
    assert.equal(usernameDbFailure(new Error("boom")), null);
  });
});

describe("isEmailSignupPath", () => {
  it("matches only email sign-up", () => {
    assert.equal(isEmailSignupPath("/sign-up/email"), true);
    assert.equal(isEmailSignupPath("/api/auth/sign-up/email"), true);
    assert.equal(isEmailSignupPath("/callback/google"), false);
    assert.equal(isEmailSignupPath("/sign-in/social"), false);
    assert.equal(isEmailSignupPath(undefined), false);
  });
});
