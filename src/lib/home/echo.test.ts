import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Look } from "../looks/types.ts";
import { beatLabel, creatorRun, echoKicker, echoSnapIndex, echoSwipe, parseLegacyEchoHash, parseLookEchoSearch, pieceLine } from "./echo.ts";

function look(partial: Partial<Look> & Pick<Look, "id">): Look {
  return {
    userId: "maya",
    title: partial.id,
    caption: "",
    creator: "Maya Chen",
    imageSrc: "/look.jpg",
    createdAt: 0,
    updatedAt: 0,
    tags: [],
    ...partial,
  };
}

describe("pieceLine", () => {
  it("counts pieces and never includes a price", () => {
    assert.equal(pieceLine(look({ id: "a" })), "");
    assert.equal(
      pieceLine(
        look({
          id: "b",
          tags: [
            {
              id: "t",
              x: 0,
              y: 0,
              name: "Coat",
              brand: "",
              price: "480",
              currency: "EUR",
              url: "",
              retailerId: "",
            },
          ],
        }),
      ),
      "1 piece",
    );
  });
});

describe("echoKicker", () => {
  it("shows the creator only, never the house", () => {
    assert.equal(echoKicker(look({ id: "a", creator: "Maya Chen" }), "Atelier Noir"), "Maya Chen");
    assert.equal(echoKicker(look({ id: "a", creator: "Atelier Noir" }), "Atelier Noir"), "Atelier Noir");
    assert.equal(echoKicker(look({ id: "b", creator: "  " })), "");
  });
});

describe("beatLabel", () => {
  it("keeps a short caption and drops a long one", () => {
    assert.equal(beatLabel(look({ id: "a", caption: "Friday night linen" })), "Friday night linen");
    assert.equal(beatLabel(look({ id: "b", caption: "x".repeat(43) })), null);
    assert.equal(beatLabel(look({ id: "c" })), null);
  });
});

describe("legacy echo redirects", () => {
  it("parses the old home hash and look search flag", () => {
    assert.equal(parseLegacyEchoHash(""), null);
    assert.deepEqual(parseLegacyEchoHash("#echo"), { lookId: "" });
    assert.deepEqual(parseLegacyEchoHash("#echo:seed-sunday-coat"), { lookId: "seed-sunday-coat" });
    assert.deepEqual(parseLegacyEchoHash("#echo:seed-sunday-coat:Darker|More relaxed"), { lookId: "seed-sunday-coat" });
    assert.deepEqual(parseLookEchoSearch({}), {});
    assert.deepEqual(parseLookEchoSearch({ echo: "1", trail: "Darker" }), { echo: 1 });
    assert.deepEqual(parseLookEchoSearch({ trail: "Darker" }), {});
  });
});

describe("creatorRun", () => {
  it("starts at the opened look and stays with that creator", () => {
    const run = creatorRun(look({ id: "b", userId: "maya" }), [
      look({ id: "a", userId: "maya" }),
      look({ id: "b", userId: "maya" }),
      look({ id: "c", userId: "other", creator: "Else" }),
      look({ id: "d", userId: "maya" }),
    ]);
    assert.deepEqual(
      run.map((item) => item.id),
      ["b", "d", "a"],
    );
  });
});

describe("echoSwipe", () => {
  it("follows a vertical swipe and ignores a small drag", () => {
    assert.equal(echoSwipe({ dx: 4, dy: -80, index: 0, length: 3, mode: "feed" }), "next");
    assert.equal(echoSwipe({ dx: 4, dy: 80, index: 1, length: 3, mode: "feed" }), "prev");
    assert.equal(echoSwipe({ dx: 10, dy: -20, index: 0, length: 3, mode: "feed" }), "stay");
    assert.equal(echoSwipe({ dx: 4, dy: -80, index: 2, length: 3, mode: "feed" }), "stay");
  });

  it("peels left into Echo and ends a creator run", () => {
    assert.equal(echoSwipe({ dx: -90, dy: 10, index: 0, length: 3, mode: "feed" }), "lane");
    assert.equal(echoSwipe({ dx: -20, dy: -80, index: 1, length: 2, mode: "creator" }), "end");
    assert.equal(
      echoSwipe({ dx: 0, dy: -80, index: 2, length: 2, mode: "creator", showingReturn: true }),
      "back",
    );
  });
});

describe("echo snap", () => {
  it("lands on one full plate", () => {
    assert.equal(echoSnapIndex(0, 700, 4), 0);
    assert.equal(echoSnapIndex(360, 700, 4), 1);
    assert.equal(echoSnapIndex(700, 700, 4), 1);
    assert.equal(echoSnapIndex(2000, 700, 3), 2);
    assert.equal(echoSnapIndex(10, 0, 3), 0);
  });
});
