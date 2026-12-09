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

function isWrite(text: string): boolean {
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ").trim().toLowerCase();
  return /\b(insert|update|delete|upsert|alter|create|drop|truncate)\b/.test(stripped);
}

function counting(inner: Sql): { sql: Sql; queries: string[] } {
  const queries: string[] = [];
  const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1] ?? ""}`;
    }
    queries.push(text);
    return inner(strings, ...values);
  }) as Sql;
  sql.query = async (text: string, params: unknown[] = []) => {
    queries.push(text);
    return inner.query(text, params);
  };
  return { sql, queries };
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

describe("read services", () => {
  it("does not name a seed helper", async () => {
    for (const rel of ["src/server/services/looks.ts", "src/server/services/houses.ts", "src/server/services/profiles.ts"]) {
      const source = await readFile(path.join(process.cwd(), rel), "utf8");
      assert.doesNotMatch(source, /seedCatalog|ensureFashionLabels|recordRepoSeedLedger/);
    }
  });

  it("issues no writes for look, house, and profile reads", async () => {
    const { pg, sql } = await openDb();
    const vite = await viteServer();
    try {
      const { seedCatalog } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("../../lib/looks/looks-shared.ts");
      const { makeHandle } = (await vite.ssrLoadModule("/src/lib/looks/handle.ts")) as typeof import("../../lib/looks/handle.ts");
      const looks = (await vite.ssrLoadModule("/src/server/services/looks.ts")) as typeof import("./looks.ts");
      const houses = (await vite.ssrLoadModule("/src/server/services/houses.ts")) as typeof import("./houses.ts");
      const profiles = (await vite.ssrLoadModule("/src/server/services/profiles.ts")) as typeof import("./profiles.ts");
      await seedCatalog(sql);
      const counted = counting(sql);
      const list = await looks.readPublicLookList(counted.sql);
      assert.ok(list.length > 0);
      const one = await looks.readLookById(counted.sql, list[0].id);
      assert.equal(one?.id, list[0].id);
      assert.equal(one?.creatorHandle, list[0].creatorHandle);
      assert.ok(list.some((look) => look.creatorHandle));
      await looks.readRankedCreators(counted.sql);
      const labels = await houses.readFashionLabels(counted.sql);
      if (labels[0]) await houses.readFashionLabel(counted.sql, labels[0].id);
      await houses.readFashionCollections(counted.sql);
      await houses.readRankedLabels(counted.sql);
      await profiles.readCreator(counted.sql, list[0].userId);
      await profiles.readMyAccount(counted.sql, list[0].userId);
      const withProfile = "acct-with-profile";
      const withoutProfile = "acct-without-profile";
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values
          (${withProfile}, ${"Ada Lovelace"}, ${"ada@example.com"}, ${true}, now(), now()),
          (${withoutProfile}, ${"New User"}, ${"new-user@example.com"}, ${false}, now(), now())
      `;
      await sql`
        insert into profiles (user_id, display_name, handle, city, bio)
        values (${withProfile}, ${"Ada"}, ${"ada-lovelace"}, ${"London"}, ${"Analyst"})
      `;
      const beforeAccountReads = counted.queries.length;
      const existing = await profiles.readMyAccount(counted.sql, withProfile);
      const fresh = await profiles.readMyAccount(counted.sql, withoutProfile);
      assert.equal(existing?.name, "Ada");
      assert.equal(existing?.handle, "ada-lovelace");
      assert.equal(existing?.city, "London");
      assert.equal(existing?.bio, "Analyst");
      assert.equal(existing?.email, "ada@example.com");
      assert.equal(existing?.hasPassword, false);
      assert.equal(fresh?.name, "New User");
      assert.equal(fresh?.email, "new-user@example.com");
      assert.equal(fresh?.city, "");
      assert.equal(fresh?.bio, "");
      assert.equal(fresh?.hasPassword, false);
      assert.equal(fresh?.handle, makeHandle("New User", withoutProfile));
      const accountQueries = counted.queries.slice(beforeAccountReads);
      assert.deepEqual(accountQueries.filter(isWrite), []);
      const stillMissing = await sql<{ user_id: string }>`
        select user_id from profiles where user_id = ${withoutProfile}
      `;
      assert.equal(stillMissing.length, 0);
      assert.deepEqual(counted.queries.filter(isWrite), []);
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("creates the profile row on the account write path", async () => {
    const { pg, sql } = await openDb();
    const vite = await viteServer();
    try {
      const { upsertProfile } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("../../lib/looks/looks-shared.ts");
      const userId = "acct-write-path";
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${userId}, ${"Write Path"}, ${"write-path@example.com"}, ${false}, now(), now())
      `;
      const before = await sql<{ user_id: string }>`
        select user_id from profiles where user_id = ${userId}
      `;
      assert.equal(before.length, 0);
      await upsertProfile(sql, userId, "Write Path", { handle: "write-path", city: "Paris" });
      const after = await sql<{ display_name: string; handle: string; city: string; bio: string }>`
        select display_name, handle, city, bio from profiles where user_id = ${userId}
      `;
      assert.equal(after.length, 1);
      assert.equal(after[0]?.display_name, "Write Path");
      assert.equal(after[0]?.handle, "write-path");
      assert.equal(after[0]?.city, "Paris");
      assert.equal(after[0]?.bio, "");
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("keeps the look list query count flat across five calls", async () => {
    const { pg, sql } = await openDb();
    const vite = await viteServer();
    try {
      const { seedCatalog } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("../../lib/looks/looks-shared.ts");
      const looks = (await vite.ssrLoadModule("/src/server/services/looks.ts")) as typeof import("./looks.ts");
      await seedCatalog(sql);
      const counted = counting(sql);
      const perCall: number[] = [];
      for (let n = 0; n < 5; n += 1) {
        const before = counted.queries.length;
        await looks.readPublicLookList(counted.sql);
        perCall.push(counted.queries.length - before);
      }
      assert.ok(perCall.every((count) => count === perCall[0] && count > 0 && count <= 3), perCall.join(","));
      assert.deepEqual(counted.queries.filter(isWrite), []);
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
