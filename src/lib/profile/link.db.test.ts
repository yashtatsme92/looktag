import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../db.ts";

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1] ?? ""}`;
    }
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as Sql;
  return sql;
}

describe("profile link columns", () => {
  it("stores a website and an Instagram username on the profile row", async () => {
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
    const sql = toSql(pg);
    const userId = "user-link";
    await sql`
      insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (${userId}, ${"Maya Verma"}, ${"maya@looktag.test"}, true, now(), now())
    `;
    await sql`select username_save_profile(${userId}, ${"Maya Verma"}, ${"maya-verma"}, ${"Lisbon"}, ${"Coats"})`;
    await sql`
      update profiles
      set link_url = coalesce(${"https://mayaverma.studio/"}, link_url),
          instagram_handle = coalesce(${"maya.verma"}, instagram_handle)
      where user_id = ${userId}
    `;
    const rows = await sql<{ link_url: string; instagram_handle: string }>`
      select link_url, instagram_handle from profiles where user_id = ${userId}
    `;
    assert.equal(rows[0]?.link_url, "https://mayaverma.studio/");
    assert.equal(rows[0]?.instagram_handle, "maya.verma");
    await sql`
      update profiles
      set link_url = coalesce(${""}, link_url),
          instagram_handle = coalesce(${null}, instagram_handle)
      where user_id = ${userId}
    `;
    const cleared = await sql<{ link_url: string; instagram_handle: string }>`
      select link_url, instagram_handle from profiles where user_id = ${userId}
    `;
    assert.equal(cleared[0]?.link_url, "");
    assert.equal(cleared[0]?.instagram_handle, "maya.verma");
    await pg.close();
  });
});
