import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { usernameGateOpen, usernameGateRedirect } from "./username-gate.ts";

describe("usernameGateRedirect", () => {
  it("sends a new OAuth/native account to the pick-a-username step", () => {
    assert.equal(usernameGateRedirect({ signedIn: true, onboarding: true }, "/"), "/welcome");
    assert.equal(usernameGateRedirect({ signedIn: true, onboarding: true }, "/create", "?x=1"), "/welcome?next=%2Fcreate%3Fx%3D1");
  });
  it("never prompts existing users, with or without a username", () => {
    assert.equal(usernameGateRedirect({ signedIn: true, onboarding: false }, "/create"), null);
  });
  it("ignores guests", () => {
    assert.equal(usernameGateRedirect({ signedIn: false, onboarding: true }, "/create"), null);
  });
  it("keeps the step, sign-in and legal pages reachable", () => {
    for (const path of ["/welcome", "/login", "/privacy", "/terms/", "/impressum", "/account-deletion"]) assert.equal(usernameGateOpen(path), true, path);
    assert.equal(usernameGateOpen("/welcomes"), false);
    assert.equal(usernameGateRedirect({ signedIn: true, onboarding: true }, "/welcome"), null);
  });
});
