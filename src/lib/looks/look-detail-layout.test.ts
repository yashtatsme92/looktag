import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { lookDetailUsesSplit } from "./look-detail-layout.ts";

describe("look detail layout", () => {
  it("uses the photo plate on phone and tablet, and the split panel on desktop", () => {
    assert.equal(lookDetailUsesSplit("phone"), false);
    assert.equal(lookDetailUsesSplit("tablet"), false);
    assert.equal(lookDetailUsesSplit("desktop"), true);
  });

  it("look page view switches on desktop chrome only", async () => {
    const source = await readFile(new URL("../../components/looks/look-page-view.tsx", import.meta.url), "utf8");
    assert.match(source, /lookDetailUsesSplit\(chrome\)/);
    assert.doesNotMatch(source, /chrome !== "phone"/);
  });
});
