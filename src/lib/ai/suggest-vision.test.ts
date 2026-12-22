import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { asVisionItem, clampPercent, normalizeGeminiCoordinate, pieceSearchQueries } from "./suggest-vision.ts";

describe("normalizeGeminiCoordinate", () => {
  it("scales 0..1 fractions up to percents and leaves 0 alone", () => {
    assert.equal(normalizeGeminiCoordinate(0), 0);
    assert.equal(normalizeGeminiCoordinate(0.5), 50);
    assert.equal(normalizeGeminiCoordinate(1), 100);
    assert.equal(clampPercent(0.5), 50);
    assert.equal(clampPercent(0.08), 8);
    assert.equal(clampPercent(1), 92);
  });

  it("keeps 0..100 percents and clamps them to 8..92", () => {
    assert.equal(normalizeGeminiCoordinate(50), 50);
    assert.equal(normalizeGeminiCoordinate(8), 8);
    assert.equal(normalizeGeminiCoordinate(100), 100);
    assert.equal(clampPercent(50), 50);
    assert.equal(clampPercent(8), 8);
    assert.equal(clampPercent(92), 92);
    assert.equal(clampPercent(0), 8);
    assert.equal(clampPercent(100), 92);
  });

  it("scales 0..1000 tenths down, then clamps", () => {
    assert.equal(normalizeGeminiCoordinate(500), 50);
    assert.equal(normalizeGeminiCoordinate(101), 10.1);
    assert.equal(normalizeGeminiCoordinate(1000), 100);
    assert.equal(normalizeGeminiCoordinate(1001), 1001);
    assert.equal(clampPercent(500), 50);
    assert.equal(clampPercent(101), 10);
    assert.equal(clampPercent(1000), 92);
    assert.equal(clampPercent(Number.NaN), 50);
  });
});

describe("asVisionItem", () => {
  it("reads query from the pieces schema and searchQuery from older replies", () => {
    const fromQuery = asVisionItem({
      name: "Wool coat",
      brand: "COS",
      query: "COS wool coat",
      x: 0.48,
      y: 360,
    });
    assert.equal(fromQuery?.searchQuery, "COS wool coat");
    assert.equal(fromQuery?.x, 0.48);
    assert.equal(fromQuery?.y, 360);
    assert.equal(clampPercent(fromQuery?.x ?? 0), 48);
    assert.equal(clampPercent(fromQuery?.y ?? 0), 36);

    const fromSearch = asVisionItem({ name: "Bag", searchQuery: "black leather bag", x: 40, y: 60 });
    assert.equal(fromSearch?.searchQuery, "black leather bag");
    assert.equal(fromSearch?.queryLocal, "");
    assert.equal(asVisionItem({ brand: "COS" }), null);
    const local = asVisionItem({
      name: "Wool coat",
      query: "COS brown wool coat",
      queryLocal: "COS brauner Wollmantel",
      x: 40,
      y: 30,
    });
    assert.equal(local?.queryLocal, "COS brauner Wollmantel");
    assert.deepEqual(pieceSearchQueries(local!, "DE"), ["COS brauner Wollmantel", "COS brown wool coat"]);
    assert.deepEqual(pieceSearchQueries(local!, "US"), ["COS brown wool coat"]);
    assert.deepEqual(pieceSearchQueries({ searchQuery: "COS brown wool coat", queryLocal: "COS brown wool coat" }, "DE"), [
      "COS brown wool coat",
    ]);
  });
});
