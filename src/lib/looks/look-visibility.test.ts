import assert from "node:assert/strict";
import { test } from "node:test";
import { lookVisibilityCopy } from "./look-visibility.ts";

test("publish confirmation explains the look becomes public", () => {
  const copy = lookVisibilityCopy("publish");
  assert.equal(copy.title, "Publish look?");
  assert.match(copy.body, /publicly visible/);
  assert.match(copy.body, /profile/);
  assert.match(copy.body, /Looktag/);
  assert.equal(copy.confirm, "Publish");
  assert.equal(copy.pending, "Publishing...");
  assert.equal(copy.success, "Look published");
  assert.doesNotMatch(`${copy.title} ${copy.body} ${copy.confirm}`, /\u2014/);
});

test("unpublish confirmation explains the look returns to Not published", () => {
  const copy = lookVisibilityCopy("unpublish");
  assert.equal(copy.title, "Unpublish look?");
  assert.match(copy.body, /hidden from public pages/);
  assert.match(copy.body, /Not published/);
  assert.match(copy.body, /You tab/);
  assert.equal(copy.confirm, "Unpublish");
  assert.equal(copy.pending, "Unpublishing...");
  assert.equal(copy.success, "Look unpublished");
  assert.doesNotMatch(`${copy.title} ${copy.body} ${copy.confirm}`, /\u2014/);
});
