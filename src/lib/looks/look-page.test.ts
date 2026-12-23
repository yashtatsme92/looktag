import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { resolveLookPageLook } from "./look-page.ts";
import type { Look } from "./types.ts";

function look(id: string, extras: Partial<Look> = {}): Look {
  return {
    id,
    userId: "u",
    title: id,
    caption: "",
    creator: "You",
    imageSrc: "/looks/sunday-coat.webp",
    createdAt: 1,
    updatedAt: 1,
    tags: [],
    ...extras,
  };
}

describe("look page server 404", () => {
  it("renders not-found when the server returns 404 even if the store still has the look", () => {
    const stored = look("house-noir-column");
    assert.equal(resolveLookPageLook("house-noir-column", null, stored), undefined);
    assert.equal(resolveLookPageLook("house-noir-column", undefined, stored), undefined);
  });

  it("keeps the server look when the loader found it", () => {
    const server = look("live-look", { creatorHandle: "maya" });
    const stored = look("live-look");
    assert.equal(resolveLookPageLook("live-look", server, stored)?.id, "live-look");
    assert.equal(resolveLookPageLook("live-look", server, stored)?.creatorHandle, "maya");
  });

  it("look route uses the server result and does not fall back to the store copy", async () => {
    const route = await readFile(new URL("../../routes/looks.$lookId.tsx", import.meta.url), "utf8");
    const source = await readFile(new URL("../../components/looks/look-page-view.tsx", import.meta.url), "utf8");
    assert.match(route, /LookPageView/);
    assert.match(source, /resolveLookPageLook\(lookId, ssrLook, lookFromStore\)/);
    assert.match(source, /Look not found/);
    assert.match(source, /lookDetailUsesSplit\(chrome\)/);
    assert.doesNotMatch(source, /lookFromStore \?\?/);
  });
});
