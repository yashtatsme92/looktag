import { strict as assert } from "node:assert";
import { test } from "node:test";
import { changeCreatorFollow, refreshFollowCountDeltas, updateFollowCountDeltas, type FollowCountPhase } from "./profile-follow.ts";

function deferred() {
  let resolve!: (following: boolean) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<boolean>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("signed-in follows and unfollows update optimistically and roll back on failure", async () => {
  for (const wasFollowing of [false, true]) {
    const request = deferred();
    const changes: Array<[number, FollowCountPhase]> = [];
    const result = changeCreatorFollow(wasFollowing, false, () => request.promise, (delta, phase) => changes.push([delta, phase]));
    const delta = wasFollowing ? -1 : 1;
    assert.deepEqual(changes, [[delta, "optimistic"]]);
    request.reject(new Error("offline"));
    await assert.rejects(result, /offline/);
    assert.deepEqual(changes, [[delta, "optimistic"], [delta, "failure"]]);
  }
});

test("resumed guest follows change the count only after successful persistence", async () => {
  const changes: Array<[number, FollowCountPhase]> = [];
  const request = deferred();
  const result = changeCreatorFollow(false, true, () => request.promise, (delta, phase) => changes.push([delta, phase]));
  assert.equal(changes.length, 0);
  request.resolve(true);
  assert.equal(await result, true);
  assert.deepEqual(changes, [[1, "success"]]);

  const failed = deferred();
  const rejected = changeCreatorFollow(false, true, () => failed.promise, (delta, phase) => changes.push([delta, phase]));
  failed.reject(new Error("offline"));
  await assert.rejects(rejected, /offline/);
  assert.deepEqual(changes, [[1, "success"]]);
});

test("refreshed loader counts replace committed deltas without losing an in-flight rollback", () => {
  const committed = updateFollowCountDeltas({ committed: 0, pending: 1 }, 1, "success");
  assert.deepEqual(committed, { committed: 1, pending: 0 });
  assert.deepEqual(refreshFollowCountDeltas(committed), { committed: 0, pending: 0 });
  const pending = updateFollowCountDeltas(committed, -1, "optimistic");
  assert.deepEqual(updateFollowCountDeltas(refreshFollowCountDeltas(pending), -1, "failure"), { committed: 0, pending: 0 });
});
