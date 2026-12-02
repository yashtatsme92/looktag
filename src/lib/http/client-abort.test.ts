import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isClientAbort, settleRequestError } from "./client-abort.ts";

describe("client abort", () => {
  it("logs an aborted request as a handled 499 and does not error", () => {
    const info: string[] = [];
    const errors: string[] = [];
    const originalInfo = console.info;
    const originalError = console.error;
    console.info = (...args: unknown[]) => {
      info.push(args.map(String).join(" "));
    };
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    };
    const error = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    try {
      const settled = settleRequestError(error);
      assert.deepEqual(settled, { handled: true, status: 499 });
      assert.equal(isClientAbort(error), true);
      assert.match(info.join("\n"), /\[http\] client aborted 499/);
      assert.deepEqual(errors, []);
      const again = settleRequestError(error);
      assert.deepEqual(again, { handled: true, status: 499 });
      assert.equal(info.length, 1);
    } finally {
      console.info = originalInfo;
      console.error = originalError;
    }
  });

  it("leaves a real failure unhandled by the abort helper", () => {
    const info: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      info.push(args.map(String).join(" "));
    };
    try {
      const settled = settleRequestError(new Error("database down"));
      assert.deepEqual(settled, { handled: false });
      assert.deepEqual(info, []);
    } finally {
      console.info = originalInfo;
    }
  });
});
