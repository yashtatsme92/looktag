import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forgetMemo, memoPromise, primeMemo, resetMemoPromise } from "./memo-promise.ts";

describe("memoPromise", () => {
  it("shares one in-flight call and then the settled value", async () => {
    resetMemoPromise();
    let calls = 0;
    const load = () => {
      calls += 1;
      return Promise.resolve(calls);
    };
    const [a, b] = await Promise.all([memoPromise("k", load), memoPromise("k", load)]);
    assert.equal(a, 1);
    assert.equal(b, 1);
    assert.equal(calls, 1);
    assert.equal(await memoPromise("k", load), 1);
    assert.equal(calls, 1);
  });

  it("does not cache a rejection", async () => {
    resetMemoPromise();
    let calls = 0;
    const load = () => {
      calls += 1;
      return Promise.reject(new Error("nope"));
    };
    await assert.rejects(() => memoPromise("bad", load));
    await assert.rejects(() => memoPromise("bad", load));
    assert.equal(calls, 2);
  });

  it("primes a value so the next read does not call load", async () => {
    resetMemoPromise();
    primeMemo("labels", ["seed"]);
    let calls = 0;
    const value = await memoPromise("labels", () => {
      calls += 1;
      return Promise.resolve(["fresh"]);
    });
    assert.deepEqual(value, ["seed"]);
    assert.equal(calls, 0);
  });

  it("forgets a settled value so the next read loads again", async () => {
    resetMemoPromise();
    primeMemo("my-house", { status: "rejected" });
    forgetMemo("my-house");
    let calls = 0;
    const value = await memoPromise("my-house", () => {
      calls += 1;
      return Promise.resolve({ status: "pending" });
    });
    assert.deepEqual(value, { status: "pending" });
    assert.equal(calls, 1);
  });
});
