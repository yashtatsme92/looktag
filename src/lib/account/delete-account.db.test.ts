import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../providers/db/types.ts";
import { deleteUserAccount } from "./delete-account.ts";

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1] ?? ""}`;
    }
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function openDb(): Promise<{ pg: EmbeddedDb; sql: Sql }> {
  const pg = await openMemoryPglite({ 20: (value: string) => Number(value) });
  await pg.waitReady;
  const dir = path.join(process.cwd(), "migrations");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql"));
  const files = new Map<string, string>();
  for (const name of names) files.set(name, await readFile(path.join(dir, name), "utf8"));
  for (const file of pendingMigrations([...files.keys()], [])) {
    const source = files.get(file.name);
    if (source) await pg.exec(source);
  }
  return { pg, sql: toSql(pg) };
}

async function insertUser(sql: Sql, id: string, email: string) {
  await sql`
    insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
    values (${id}, ${id}, ${email}, true, now(), now())
  `;
  await sql`
    insert into "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId")
    values (${`sess-${id}`}, now() + interval '1 day', ${`tok-${id}`}, now(), now(), ${id})
  `;
  await sql`
    insert into "account" ("id", "accountId", "providerId", "userId", "createdAt", "updatedAt")
    values (${`acct-${id}`}, ${email}, 'credential', ${id}, now(), now())
  `;
}

async function insertLook(sql: Sql, id: string, userId: string) {
  await sql`
    insert into looks (
      id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
      pin_count, compared_count, retailer_count, published, created_at, updated_at
    ) values (
      ${id}, ${userId}, ${id}, '', ${userId}, '/looks/sunday-coat.webp', '[]', '[]',
      0, 0, 0, true, 1, 1
    )
  `;
}

describe("delete user account", () => {
  let pg: EmbeddedDb;
  let sql: Sql;

  before(async () => {
    ({ pg, sql } = await openDb());
    await insertUser(sql, "user-a", "a@example.com");
    await insertUser(sql, "user-b", "b@example.com");
    await sql`
      insert into profiles (user_id, display_name, handle)
      values ('user-a', 'A', 'usera'), ('user-b', 'B', 'userb')
    `;
    await insertLook(sql, "look-a", "user-a");
    await insertLook(sql, "look-b", "user-b");
    await sql`insert into look_saves (user_id, look_id) values ('user-a', 'look-b'), ('user-b', 'look-a'), ('user-b', 'look-b')`;
    await sql`insert into creator_follows (user_id, creator_user_id) values ('user-a', 'user-b'), ('user-b', 'user-a')`;
    await sql`
      insert into fashion_labels (id, name, handle, bio, city, moods_json, scouted, created_at, owner_user_id)
      values ('label-owned', 'Owned', 'owned', '', '', '[]', false, 1, 'user-a')
    `;
    await sql`insert into house_follows (user_id, label_id) values ('user-a', 'label-owned')`;
    await sql`
      insert into feedback (id, type, message, user_id, username, reply_email)
      values ('fb-a', 'note', 'hello', 'user-a', 'usera', 'a@example.com')
    `;
    await sql`
      insert into verification ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt")
      values ('ver-a', 'a@example.com', 'token', now() + interval '1 hour', now(), now())
    `;
  });

  it("rolls back a failed transaction and leaves the account in place", async () => {
    await pg.query("begin");
    try {
      const tx = toSql({
        query: (text: string, params?: unknown[]) => pg.query(text, params),
      } as EmbeddedDb);
      await deleteUserAccount(tx, "user-a", "a@example.com");
      throw new Error("boom");
    } catch (error) {
      assert.equal((error as Error).message, "boom");
      await pg.query("rollback");
    }
    const users = await sql<{ id: string }>`select id from "user" where id = 'user-a'`;
    const looks = await sql<{ id: string }>`select id from looks where id = 'look-a'`;
    assert.equal(users.length, 1);
    assert.equal(looks.length, 1);
  });

  it("deletes the signed-in user and keeps the other account intact", async () => {
    await pg.transaction(async (tx) => {
      const wrapped = toSql({
        query: (text: string, params?: unknown[]) => tx.query(text, params),
      } as EmbeddedDb);
      await deleteUserAccount(wrapped, "user-a", "a@example.com");
    });

    assert.equal((await sql`select id from "user" where id = 'user-a'`).length, 0);
    assert.equal((await sql`select id from "session" where "userId" = 'user-a'`).length, 0);
    assert.equal((await sql`select id from "account" where "userId" = 'user-a'`).length, 0);
    assert.equal((await sql`select user_id from profiles where user_id = 'user-a'`).length, 0);
    assert.equal((await sql`select id from looks where id = 'look-a'`).length, 0);
    assert.equal((await sql`select user_id from look_saves where user_id = 'user-a'`).length, 0);
    assert.equal((await sql`select look_id from look_saves where look_id = 'look-a'`).length, 0);
    assert.equal((await sql`select user_id from creator_follows where creator_user_id = 'user-a'`).length, 0);
    assert.equal((await sql`select user_id from house_follows where user_id = 'user-a'`).length, 0);
    assert.equal((await sql`select id from verification where identifier = 'a@example.com'`).length, 0);

    const other = await sql<{ id: string }>`select id from "user" where id = 'user-b'`;
    const otherLook = await sql<{ id: string }>`select id from looks where id = 'look-b'`;
    const otherSave = await sql<{ look_id: string }>`select look_id from look_saves where user_id = 'user-b'`;
    const house = await sql<{ owner_user_id: string | null }>`select owner_user_id from fashion_labels where id = 'label-owned'`;
    const feedback = await sql<{ user_id: string | null; username: string | null }>`
      select user_id, username from feedback where id = 'fb-a'
    `;
    assert.equal(other[0]?.id, "user-b");
    assert.equal(otherLook[0]?.id, "look-b");
    assert.deepEqual(
      otherSave.map((row) => row.look_id),
      ["look-b"],
    );
    assert.equal(house[0]?.owner_user_id, null);
    assert.equal(feedback[0]?.user_id, null);
    assert.equal(feedback[0]?.username, null);
  });
});
