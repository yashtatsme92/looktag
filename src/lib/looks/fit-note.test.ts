import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FIT_NOTE_MAX_LENGTH,
  fitNoteIsValid,
  normalizeFitNote,
  normalizeLookTags,
  syncTag,
} from "./offers.ts";
import { createLookRequestSchema, lookResponseSchema } from "./api-contract.ts";
import type { ProductTag } from "./types.ts";

function pin(partial: Partial<ProductTag> = {}): ProductTag {
  return {
    id: "pin-1",
    x: 40,
    y: 50,
    name: "Wool coat",
    brand: "COS",
    price: "",
    currency: "EUR",
    url: "",
    retailerId: "",
    ...partial,
  };
}

const lookBody = {
  title: "Sunday Coat",
  imageSrc: "/looks/sunday-coat.webp",
};

describe("fit note normalization", () => {
  it("trims a note and turns blanks into null", () => {
    assert.equal(normalizeFitNote("  Wearing size S, runs oversized  "), "Wearing size S, runs oversized");
    assert.equal(normalizeFitNote(""), null);
    assert.equal(normalizeFitNote("   "), null);
    assert.equal(normalizeFitNote(null), null);
    assert.equal(normalizeFitNote(undefined), null);
  });

  it("accepts omitted notes and rejects notes over 120 characters", () => {
    assert.equal(FIT_NOTE_MAX_LENGTH, 120);
    assert.equal(fitNoteIsValid(undefined), true);
    assert.equal(fitNoteIsValid(null), true);
    assert.equal(fitNoteIsValid("a".repeat(120)), true);
    assert.equal(fitNoteIsValid(`  ${"a".repeat(120)}  `), true);
    assert.equal(fitNoteIsValid("a".repeat(121)), false);
  });

  it("keeps a trimmed note on the pin and drops an empty one", () => {
    assert.equal(syncTag(pin({ fitNote: "  Size S  " })).fitNote, "Size S");
    assert.equal("fitNote" in syncTag(pin({ fitNote: "   " })), false);
    assert.equal("fitNote" in syncTag(pin()), false);
    const look = normalizeLookTags({ tags: [pin({ fitNote: " Runs large " })] });
    assert.equal(look.tags[0]?.fitNote, "Runs large");
  });
});

describe("fit note API contracts", () => {
  it("accepts create payloads that omit fitNote", () => {
    const parsed = createLookRequestSchema.parse({
      ...lookBody,
      tags: [pin()],
    });
    assert.equal(parsed.tags?.[0]?.fitNote, undefined);
  });

  it("trims fitNote on create and treats blank as omitted", () => {
    const trimmed = createLookRequestSchema.parse({
      ...lookBody,
      tags: [pin({ fitNote: "  Size S, runs oversized  " })],
    });
    assert.equal(trimmed.tags?.[0]?.fitNote, "Size S, runs oversized");
    const blank = createLookRequestSchema.parse({
      ...lookBody,
      tags: [pin({ fitNote: "   " })],
    });
    assert.equal(blank.tags?.[0]?.fitNote, undefined);
    const cleared = createLookRequestSchema.parse({
      ...lookBody,
      tags: [pin({ fitNote: null })],
    });
    assert.equal(cleared.tags?.[0]?.fitNote, undefined);
  });

  it("rejects a fit note longer than 120 characters", () => {
    assert.equal(
      createLookRequestSchema.safeParse({
        ...lookBody,
        tags: [pin({ fitNote: "a".repeat(121) })],
      }).success,
      false,
    );
    assert.equal(
      createLookRequestSchema.safeParse({
        ...lookBody,
        tags: [pin({ fitNote: "a".repeat(120) })],
      }).success,
      true,
    );
  });

  it("returns fitNote on a look response and stays valid when it is omitted", () => {
    const withNote = lookResponseSchema.parse({
      id: "look-fit",
      userId: "user-1",
      title: "Sunday Coat",
      caption: "",
      creator: "Maya",
      imageSrc: "/looks/sunday-coat.webp",
      createdAt: 1,
      updatedAt: 1,
      tags: [pin({ fitNote: "Size S" })],
    });
    assert.equal(withNote.tags[0]?.fitNote, "Size S");
    const omitted = lookResponseSchema.parse({
      id: "look-fit",
      userId: "user-1",
      title: "Sunday Coat",
      caption: "",
      creator: "Maya",
      imageSrc: "/looks/sunday-coat.webp",
      createdAt: 1,
      updatedAt: 1,
      tags: [pin()],
    });
    assert.equal(omitted.tags[0]?.fitNote, undefined);
  });
});
