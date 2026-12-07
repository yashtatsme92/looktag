import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Sql } from "../../lib/providers/db/types.ts";
import { assertUsernameReady, USERNAME_FIRST } from "./username-gate.ts";
import { addSave, mergeGuestSaves } from "./saves.ts";
import { addCreatorFollow, addHouseFollow, mergeGuestCreators, mergeGuestHouses } from "./follows.ts";
import { createCheckLimiter } from "../../lib/usernames/check-limit.ts";

/** A Sql stand-in that answers the gate query and records every statement. */
function fakeSql(needsUsername: boolean) {
  const statements: string[] = [];
  const run = async (strings: TemplateStringsArray) => {
    statements.push(strings.join("?"));
    if (/username_onboarding/.test(strings.join("?"))) return [{ needed: needsUsername }];
    return [];
  };
  const sql = Object.assign(run, { query: async () => [] }) as unknown as Sql;
  return { sql, statements };
}

async function refused(promise: Promise<unknown>) {
  await assert.rejects(promise, (error: Error & { status?: number }) => {
    assert.equal(error.message, USERNAME_FIRST);
    assert.equal(error.status, 403);
    return true;
  });
}

describe("one onboarding gate for every write", () => {
  it("refuses a needs-username account with 403 before touching any other table", async () => {
    for (const write of [
      (sql: Sql) => assertUsernameReady(sql, "u"),
      (sql: Sql) => addSave(sql, "u", "look-1"),
      (sql: Sql) => addCreatorFollow(sql, "u", "creator-1"),
      (sql: Sql) => addHouseFollow(sql, "u", "label-1"),
      (sql: Sql) => mergeGuestSaves(sql, "u", ["look-1"]),
      (sql: Sql) => mergeGuestCreators(sql, "u", ["creator-1"]),
      (sql: Sql) => mergeGuestHouses(sql, "u", ["label-1"]),
    ]) {
      const { sql, statements } = fakeSql(true);
      await refused(write(sql));
      assert.equal(statements.length, 1, "only the gate query ran");
    }
  });

  it("lets everyone else through", async () => {
    const { sql } = fakeSql(false);
    await assertUsernameReady(sql, "u");
    assert.deepEqual(await mergeGuestSaves(sql, "u", []), []);
  });

  it("an empty guest merge does not trip the gate", async () => {
    const { sql } = fakeSql(true);
    assert.deepEqual(await mergeGuestSaves(sql, "u", []), []);
    assert.deepEqual(await mergeGuestHouses(sql, "u", []), []);
    assert.deepEqual(await mergeGuestCreators(sql, "u", []), []);
  });
});

describe("public username check limiter", () => {
  it("allows a burst, then refuses, then recovers", () => {
    const limiter = createCheckLimiter(3, 1_000);
    assert.equal(limiter.allow("ip", 0), true);
    assert.equal(limiter.allow("ip", 1), true);
    assert.equal(limiter.allow("ip", 2), true);
    assert.equal(limiter.allow("ip", 3), false);
    assert.equal(limiter.allow("other", 3), true);
    assert.equal(limiter.allow("ip", 1_100), true);
  });
});
