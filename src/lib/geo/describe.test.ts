import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeHouse, describeLook } from "./describe.ts";

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean);
}

describe("describeLook", () => {
  it("uses the caption, creator, pieces, and categories, and stays at two sentences", () => {
    const text = describeLook({
      title: "Sunday Coat",
      caption: "Camel wool, cream knit.",
      creator: "Maya Chen",
      house: "Atelier Noir",
      pieces: [
        { name: "Oversized Wool Coat", brand: "COS" },
        { name: "Cashmere Turtleneck", brand: "Uniqlo" },
      ],
      categories: ["tailored"],
    });
    assert.ok(sentences(text).length >= 2);
    assert.match(text, /Sunday Coat is a look by Maya Chen/);
    assert.match(text, /Camel wool, cream knit/);
    assert.match(text, /The house is Atelier Noir/);
    assert.match(text, /Oversized Wool Coat by COS/);
    assert.match(text, /Cashmere Turtleneck by Uniqlo/);
    assert.match(text, /tailored/);
    assert.equal(text.includes("undefined"), false);
  });

  it("stays non-empty when fields are missing and never prints undefined", () => {
    const text = describeLook({
      title: undefined,
      caption: null,
      creator: "undefined",
      house: "",
      pieces: [{ name: undefined, brand: null }, { name: "  ", brand: "undefined" }],
      categories: [null, "undefined", ""],
    });
    assert.ok(text.length > 0);
    assert.ok(sentences(text).length >= 2);
    assert.equal(text.toLowerCase().includes("undefined"), false);
    assert.match(text, /This is a look on Looktag/);
  });
});

describe("describeHouse", () => {
  it("builds two sentences from the name, city, bio, and scouted mark", () => {
    const text = describeHouse({
      name: "Atelier Noir",
      city: "Paris",
      bio: "Evening tailoring.",
      scouted: true,
      lines: ["Kinkistyles"],
      categories: ["evening"],
    });
    assert.ok(sentences(text).length >= 2);
    assert.match(text, /Atelier Noir is a fashion house in Paris/);
    assert.match(text, /Evening tailoring/);
    assert.match(text, /Scouted/);
    assert.match(text, /Kinkistyles/);
    assert.match(text, /evening/);
    assert.equal(text.includes("undefined"), false);
  });

  it("does not invent a city or a scouted mark", () => {
    const text = describeHouse({ name: "Plain House", scouted: false, city: null, bio: null });
    assert.ok(sentences(text).length >= 2);
    assert.match(text, /Plain House is a fashion house on Looktag/);
    assert.equal(text.includes("Paris"), false);
    assert.equal(text.includes("Scouted"), false);
    assert.equal(text.includes("undefined"), false);
  });
});
