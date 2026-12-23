import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { echoResponseSchema } from "@looktag/shared/looks-api";
import type { Look, ProductTag } from "../../lib/looks/types.ts";
import {
  brandCategoryScorer,
  categoryOf,
  compareEchoMatches,
  creatorScorer,
  diversifyEchoMatches,
  echoWhy,
  extractEchoFeatures,
  houseScorer,
  moodScorer,
  normalizePieceUrl,
  pageWhyThese,
  pieceScorer,
  qualifiesEchoMatch,
  scoreEchoCandidate,
  toEchoCard,
  visualScorer,
  type EchoFeatures,
  type EchoMatch,
  type Scorer,
} from "../../lib/echo/score.ts";

function tag(partial: Partial<ProductTag> & Pick<ProductTag, "name">): ProductTag {
  return {
    id: partial.id ?? partial.name,
    x: 0,
    y: 0,
    brand: "",
    price: "120",
    currency: "EUR",
    url: "",
    retailerId: "",
    ...partial,
  };
}

function look(partial: Partial<Look> & Pick<Look, "id">): Look {
  return {
    userId: "maya",
    title: partial.id,
    caption: "",
    creator: "Maya Chen",
    imageSrc: "/look.jpg",
    createdAt: 1,
    updatedAt: 1,
    tags: [],
    ...partial,
  };
}

function features(partial: Partial<EchoFeatures> & Pick<EchoFeatures, "id">): EchoFeatures {
  return {
    userId: "maya",
    createdAt: 1,
    pieceKeys: new Set(),
    brandCats: new Set(),
    brands: new Set(),
    houseIds: new Set(),
    moods: new Set(),
    houseNames: new Map(),
    ...partial,
  };
}

describe("normalizePieceUrl", () => {
  it("lowercases host and path and strips query, hash, utm and a trailing slash", () => {
    assert.equal(
      normalizePieceUrl("https://WWW.COS.com/Coat/?utm_source=ig&color=camel#hero"),
      "www.cos.com/coat",
    );
    assert.equal(normalizePieceUrl("https://shop.example/piece/"), "shop.example/piece");
  });
});

describe("categoryOf", () => {
  it("maps pin names onto garment categories", () => {
    assert.equal(categoryOf("Camel wool coat"), "outerwear");
    assert.equal(categoryOf("Cream knit"), "knitwear");
    assert.equal(categoryOf("Wool blazer"), "tailoring");
    assert.equal(categoryOf("Oxford shirt"), "shirt");
    assert.equal(categoryOf("Wide trousers"), "trousers");
    assert.equal(categoryOf("Selvedge jeans"), "denim");
    assert.equal(categoryOf("Silk dress"), "dress");
    assert.equal(categoryOf("Pleat skirt"), "skirt");
    assert.equal(categoryOf("Leather loafers"), "shoes");
    assert.equal(categoryOf("Canvas tote"), "bag");
    assert.equal(categoryOf("Wool scarf"), "accessory");
    assert.equal(categoryOf("Unknown object"), "other");
  });
});

describe("same piece", () => {
  it("matches normalized urls and style ids", () => {
    const src = extractEchoFeatures(
      look({
        id: "src",
        tags: [tag({ name: "Coat", url: "https://cos.com/coat/?utm_source=x", styleId: "style-coat" })],
      }),
    );
    const cand = extractEchoFeatures(
      look({
        id: "cand",
        tags: [tag({ name: "Coat", wornUrl: "https://COS.com/coat/", offers: [{ id: "o", url: "https://other.example/x", price: "1", currency: "EUR", retailerId: "x" }] })],
      }),
    );
    const styleOnly = extractEchoFeatures(look({ id: "style", tags: [tag({ name: "Other", styleId: "style-coat" })] }));
    assert.equal(pieceScorer(src, cand)?.weight, 40);
    assert.equal(pieceScorer(src, styleOnly)?.label, "Same piece");
  });
});

describe("brand and category", () => {
  it("scores brand plus category above brand-only", () => {
    const src = extractEchoFeatures(look({ id: "src", tags: [tag({ name: "Cream knit", brand: "COS" })] }));
    const sameCat = extractEchoFeatures(look({ id: "a", tags: [tag({ name: "Rib sweater", brand: "cos" })] }));
    const otherCat = extractEchoFeatures(look({ id: "b", tags: [tag({ name: "Wool coat", brand: "COS" })] }));
    assert.equal(brandCategoryScorer(src, sameCat)?.weight, 15);
    assert.equal(brandCategoryScorer(src, sameCat)?.label, "Same brand · Knitwear");
    assert.equal(brandCategoryScorer(src, otherCat)?.weight, 5);
    assert.equal(brandCategoryScorer(src, otherCat)?.label, "Same brand");
  });

  it("caps brand-category and brand-only weights", () => {
    const src = features({
      id: "src",
      brandCats: new Set(["cos|knitwear", "cos|outerwear", "arket|shirt"]),
      brands: new Set(["cos", "arket", "toteme"]),
    });
    const cand = features({
      id: "cand",
      brandCats: new Set(["cos|knitwear", "cos|outerwear", "arket|shirt"]),
      brands: new Set(["cos", "arket", "toteme"]),
    });
    assert.equal(brandCategoryScorer(src, cand)?.weight, 30);
    const brandOnlySrc = features({ id: "s", brands: new Set(["a", "b", "c"]), brandCats: new Set(["a|knitwear"]) });
    const brandOnlyCand = features({ id: "c", brands: new Set(["a", "b", "c"]), brandCats: new Set(["a|shoes"]) });
    assert.equal(brandCategoryScorer(brandOnlySrc, brandOnlyCand)?.weight, 10);
  });
});

describe("house", () => {
  it("matches a House via the collection label or a pin styleId", () => {
    const viaCollection = extractEchoFeatures(look({ id: "src", collectionId: "line-1" }), {
      collectionLabelId: "label-noir",
      collectionHouseName: "Atelier Noir",
    });
    const viaStyle = extractEchoFeatures(look({ id: "cand", tags: [tag({ name: "Coat", styleId: "style-1" })] }), {
      styleLabels: new Map([["style-1", { labelId: "label-noir", houseName: "Atelier Noir" }]]),
    });
    assert.equal(houseScorer(viaCollection, viaStyle)?.weight, 20);
    assert.equal(houseScorer(viaCollection, viaStyle)?.label, "Same House · Atelier Noir");
  });
});

describe("moods", () => {
  it("scores Jaccard overlap", () => {
    const src = features({ id: "src", moods: new Set(["evening", "knit"]) });
    const cand = features({ id: "cand", moods: new Set(["evening"]) });
    const signal = moodScorer(src, cand);
    assert.ok(signal);
    assert.equal(signal?.weight, 10);
    assert.equal(signal?.label, "Same mood · evening");
  });
});

describe("threshold and creator", () => {
  it("rejects a same-creator-only look", () => {
    const src = features({ id: "src", userId: "maya", moods: new Set(["evening"]) });
    const cand = features({ id: "cand", userId: "maya", moods: new Set(["coastal"]) });
    const scored = scoreEchoCandidate(src, cand);
    assert.equal(creatorScorer(src, cand)?.weight, 4);
    assert.equal(scored.score, 4);
    assert.equal(qualifiesEchoMatch(scored.score, scored.signals), false);
  });
});

describe("caps", () => {
  it("caps same-piece weight at 80", () => {
    const src = features({ id: "src", pieceKeys: new Set(["a", "b", "c"]) });
    const cand = features({ id: "cand", pieceKeys: new Set(["a", "b", "c"]) });
    assert.equal(pieceScorer(src, cand)?.weight, 80);
  });
});

describe("diversity", () => {
  it("keeps at most 3 looks per creator in the top 12", () => {
    const matches = Array.from({ length: 16 }, (_, index) => ({
      look: { userId: index < 6 ? "maya" : `u${index}` },
      id: index,
    }));
    const diversified = diversifyEchoMatches(matches);
    const top = diversified.slice(0, 12);
    assert.equal(top.filter((item) => item.look.userId === "maya").length, 3);
    assert.equal(diversified.length, 16);
  });
});

describe("order", () => {
  it("breaks ties by created_at desc then id", () => {
    const rows = [
      { score: 20, look: { id: "b", createdAt: 1 } },
      { score: 20, look: { id: "a", createdAt: 2 } },
      { score: 20, look: { id: "c", createdAt: 2 } },
      { score: 30, look: { id: "z", createdAt: 0 } },
    ];
    assert.deepEqual(
      rows.slice().sort(compareEchoMatches).map((row) => row.look.id),
      ["z", "a", "c", "b"],
    );
  });
});

describe("why", () => {
  it("joins the top two signals and never leads with the creator", () => {
    assert.equal(
      echoWhy([
        { kind: "creator", weight: 4, label: "Same creator" },
        { kind: "piece", weight: 40, label: "Same piece" },
        { kind: "brandCategory", weight: 15, label: "Same brand · Knitwear" },
      ]),
      "Same piece · Same brand · Knitwear",
    );
  });
});

describe("sparse and empty", () => {
  it("summarizes the page why line", () => {
    const match = (kind: EchoMatch["signals"][number]["kind"]): EchoMatch => ({
      look: toEchoCard(look({ id: kind })),
      score: 20,
      signals: [{ kind, weight: 20, label: kind }],
      why: kind,
    });
    assert.equal(pageWhyThese([]), "Few looks like this yet");
    assert.match(pageWhyThese([match("piece"), match("house")], "Atelier Noir"), /shared pieces/);
  });
});

describe("pluggable scorer", () => {
  it("keeps the contract when an extra scorer is added", () => {
    const extra: Scorer = () => ({ kind: "custom", weight: 1, label: "Custom" });
    const src = features({ id: "src", moods: new Set(["knit"]) });
    const cand = features({ id: "cand", moods: new Set(["knit"]) });
    const scored = scoreEchoCandidate(src, cand, [extra]);
    assert.equal(scored.signals[0]?.kind, "custom");
    const payload = {
      source: toEchoCard(look({ id: "src" })),
      matches: [{ look: toEchoCard(look({ id: "cand" })), score: scored.score, why: echoWhy(scored.signals), signals: scored.signals }],
      isSparse: true,
      isEmpty: false,
      version: "echo-v1" as const,
    };
    assert.equal(echoResponseSchema.parse(payload).version, "echo-v1");
    assert.equal("tags" in payload.matches[0]!.look, false);
    assert.equal(visualScorer(src, cand), null);
  });
});
