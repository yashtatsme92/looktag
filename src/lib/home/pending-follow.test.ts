import assert from "node:assert/strict";
import test from "node:test";
import { clearPendingFollow, rememberPendingFollow, takePendingFollow } from "./pending-follow.ts";

test("pending follows resume once, only for the intended creator", () => {
  const entries = new Map<string, string>();
  const store = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
  rememberPendingFollow("creator-1", store);
  assert.equal(takePendingFollow("creator-2", store), false);
  assert.equal(takePendingFollow("creator-1", store), true);
  assert.equal(takePendingFollow("creator-1", store), false);
  rememberPendingFollow("creator-1", store);
  clearPendingFollow(store);
  assert.equal(takePendingFollow("creator-1", store), false);
});
