import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { createServer } from "vite";
import { openMemoryPglite, type EmbeddedDb } from "../../lib/providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../../lib/db.ts";

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) text += `$${index + 1}${strings[index + 1] ?? ""}`;
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function openDb() {
  const pg = await openMemoryPglite();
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

function viteServer() {
  return createServer({
    configFile: false,
    root: process.cwd(),
    resolve: { alias: { "@": path.join(process.cwd(), "src") } },
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
}

describe("getEchoLooks", () => {
  it("excludes the source and unpublished looks", async () => {
    const { pg, sql } = await openDb();
    const vite = await viteServer();
    try {
      const echo = (await vite.ssrLoadModule("/src/server/services/echo.ts")) as typeof import("./echo.ts");
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values ('maya', 'Maya', 'maya@example.com', true, now(), now()),
               ('other', 'Other', 'other@example.com', true, now(), now())
      `;
      await sql`
        insert into profiles (user_id, display_name, handle)
        values ('maya', 'Maya', 'maya-echo'), ('other', 'Other', 'other-echo')
      `;
      const coat = JSON.stringify([
        { id: "t1", x: 1, y: 1, name: "Camel coat", brand: "COS", price: "200", currency: "EUR", url: "https://cos.com/coat", retailerId: "cos" },
      ]);
      await sql`
        insert into looks (id, user_id, title, creator_name, image_src, moods_json, tags_json, published, created_at, updated_at)
        values
          ('src', 'maya', 'Sunday Coat', 'Maya', '/src.jpg', '["evening"]', ${coat}, true, 10, 10),
          ('same-piece', 'other', 'Camel Coat', 'Other', '/a.jpg', '["evening"]', ${coat}, true, 9, 9),
          ('draft', 'other', 'Draft Coat', 'Other', '/d.jpg', '["evening"]', ${coat}, false, 8, 8),
          ('unrelated', 'other', 'Beach', 'Other', '/b.jpg', '["coastal"]', '[]', true, 7, 7)
      `;
      const result = await echo.getEchoLooks(sql, "src");
      assert.ok(result);
      assert.equal(result?.source.id, "src");
      assert.equal(result?.matches.some((match) => match.look.id === "src"), false);
      assert.equal(result?.matches.some((match) => match.look.id === "draft"), false);
      assert.equal(result?.matches.some((match) => match.look.id === "same-piece"), true);
      assert.equal(result?.matches.some((match) => match.look.id === "unrelated"), false);
      assert.equal("tags" in (result?.matches[0]?.look ?? {}), false);
      assert.equal(await echo.getEchoLooks(sql, "missing"), null);
      assert.equal(await echo.getEchoLooks(sql, "draft"), null);
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
