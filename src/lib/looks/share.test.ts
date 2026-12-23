import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canNativeShare, lookShareUrl, shareUsesSheet } from "./share.ts";

describe("look share URL", () => {
  it("uses the canonical /looks/$id path with no search state", () => {
    const url = lookShareUrl("seed-sunday-coat");
    assert.match(url, /\/looks\/seed-sunday-coat$/);
    assert.equal(url.includes("?"), false);
    assert.equal(url.includes("lane"), false);
  });
});

describe("share surface", () => {
  it("opens the sheet on phone and tablet, and the popover from 1024", () => {
    assert.equal(shareUsesSheet(390), true);
    assert.equal(shareUsesSheet(834), true);
    assert.equal(shareUsesSheet(1023), true);
    assert.equal(shareUsesSheet(1024), false);
    assert.equal(shareUsesSheet(1112), false);
    assert.equal(shareUsesSheet(1280), false);
  });

  it("keeps the sheet on native phone chrome at any width", () => {
    assert.equal(shareUsesSheet(1280, true), true);
  });
});

describe("native share availability", () => {
  it("is false when navigator.share is missing", () => {
    assert.equal(canNativeShare(), false);
  });
});
