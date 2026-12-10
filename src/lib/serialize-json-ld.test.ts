import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serializeJsonLd } from "./serialize-json-ld.ts";

describe("serializeJsonLd", () => {
  it("escapes HTML-sensitive characters and line separators without changing values", () => {
    const value = {
      "</script><script>": "<tag> & \u2028 \u2029",
      nested: ["</ScRiPt>", "\\u003c", null, 42],
    };
    const serialized = serializeJsonLd(value);
    assert.deepEqual(JSON.parse(serialized), value);
    assert.equal(serialized.includes("<"), false);
    assert.equal(serialized.includes(">"), false);
    assert.equal(serialized.includes("&"), false);
    assert.equal(serialized.includes("\u2028"), false);
    assert.equal(serialized.includes("\u2029"), false);
    for (const escape of ["\\u003c", "\\u003e", "\\u0026", "\\u2028", "\\u2029"]) {
      assert.ok(serialized.includes(escape), `missing ${escape}`);
    }
  });
});
