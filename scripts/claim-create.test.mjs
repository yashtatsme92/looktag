import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseArgs } from "./claim-create-args.mjs";

describe("claim admin CLI arguments", () => {
  it("parses repeated piece JSON and apply flag", () => {
    const parsed = parseArgs([
      "create",
      "--piece",
      '{"x":0.2,"y":0.3,"name":"Coat","url":"https://shop.example/coat"}',
      "--piece",
      '{"x":0.5,"y":0.6,"name":"Shoes","url":"https://shop.example/shoes"}',
      "--apply",
    ]);
    assert.equal(parsed.command, "create");
    assert.equal(parsed.options.pieces.length, 2);
    assert.equal(parsed.options.apply, true);
  });

  it("rejects unexpected arguments and missing option values", () => {
    assert.throws(() => parseArgs(["list", "unexpected"]), /Unexpected argument/);
    assert.throws(() => parseArgs(["revoke", "--id"]), /Missing value for --id/);
  });
});
