import assert from "node:assert/strict";
import test from "node:test";
import { rememberPendingFollow, takePendingFollow } from "../home/pending-follow.ts";
import { clearHouseFollowRevision, houseFollowerCount, houseFollowRevision, markHouseFollowChanged, optimisticHouseFollow, pendingHouseFollowId } from "./profile-follow.ts";

test("house follow count updates immediately and rolls back a failed write", async () => {
  let count = 4;
  let reject!: (error: Error) => void;
  const write = new Promise<boolean>((_, fail) => { reject = fail; });
  const result = optimisticHouseFollow(false, (delta) => { count += delta; }, () => write);
  assert.equal(count, 5);
  reject(new Error("offline"));
  await assert.rejects(result, /offline/);
  assert.equal(count, 4);
});

test("successful follows and unfollows retain their count changes", async () => {
  let count = 4;
  const adjust = (delta: number) => { count += delta; };
  assert.equal(await optimisticHouseFollow(false, adjust, async () => true), true);
  assert.equal(count, 5);
  assert.equal(await optimisticHouseFollow(true, adjust, async () => false), false);
  assert.equal(count, 4);
});

test("resumed guest follows change the count only after the write succeeds", async () => {
  let count = 4;
  let resolve!: (following: boolean) => void;
  const write = new Promise<boolean>((done) => { resolve = done; });
  const result = optimisticHouseFollow(false, (delta) => { count += delta; }, () => write, false);
  assert.equal(count, 4);
  resolve(true);
  await result;
  assert.equal(count, 5);
  await assert.rejects(optimisticHouseFollow(false, (delta) => { count += delta; }, async () => {
    throw new Error("offline");
  }, false), /offline/);
  assert.equal(count, 5);
});

test("pending House follows cannot be consumed as creator follows", () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  rememberPendingFollow(pendingHouseFollowId("same-id"), store);
  assert.equal(takePendingFollow("same-id", store), false);
  assert.equal(takePendingFollow(pendingHouseFollowId("other-id"), store), false);
  assert.equal(takePendingFollow(pendingHouseFollowId("same-id"), store), true);
  assert.equal(takePendingFollow(pendingHouseFollowId("same-id"), store), false);
});

test("a stale refresh cannot clear a later follow change", () => {
  markHouseFollowChanged("refresh-test");
  const first = houseFollowRevision("refresh-test");
  markHouseFollowChanged("refresh-test");
  clearHouseFollowRevision("refresh-test", first);
  assert.notEqual(houseFollowRevision("refresh-test"), 0);
  clearHouseFollowRevision("refresh-test", houseFollowRevision("refresh-test"));
  assert.equal(houseFollowRevision("refresh-test"), 0);
});

test("fresh profile data replaces the previous optimistic count baseline", () => {
  const original = { followerCount: 4 };
  const change = { snapshot: original, delta: 1 };
  assert.equal(houseFollowerCount(original, change), 5);
  assert.equal(houseFollowerCount({ followerCount: 5 }, change), 5);
  const empty = { followerCount: 0 };
  assert.equal(houseFollowerCount(empty, { snapshot: empty, delta: -1 }), 0);
  assert.equal(houseFollowerCount<{ followerCount?: number }>({}, change), undefined);
});
