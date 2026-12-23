import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { createServer } from "vite";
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

describe("public look reads", () => {
  it("does not write on the home loader or listPublicLooks path", async () => {
    const readSource = await readFile(path.join(process.cwd(), "src/lib/looks/looks-read.ts"), "utf8");
    const serviceSource = await readFile(path.join(process.cwd(), "src/server/services/looks.ts"), "utf8");
    const homeSource = await readFile(path.join(process.cwd(), "src/routes/index.tsx"), "utf8");
    const apiSource = await readFile(path.join(process.cwd(), "src/routes/api/v1/looks.ts"), "utf8");
    assert.match(readSource, /readPublicLookList/);
    assert.doesNotMatch(readSource, /seedCatalog|seedAndBackfillLooks|ensureFashionLabels|recordRepoSeedLedger/);
    assert.match(serviceSource, /loadHomeLooks/);
    assert.doesNotMatch(serviceSource, /seedCatalog|seedAndBackfillLooks|ensureFashionLabels|recordRepoSeedLedger/);
    assert.match(homeSource, /loadHomeFeed/);
    assert.doesNotMatch(homeSource, /fetch\([`'"]\/api\/v1/);
    assert.match(apiSource, /readPublicLookList/);

    const { pg, sql } = await openDb();
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { seedCatalog } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("./looks-shared.ts");
      const { loadPublicLooks } = (await vite.ssrLoadModule(
        "/src/lib/looks/public-read.ts",
      )) as typeof import("./public-read.ts");
      const { loadHomeLooks } = (await vite.ssrLoadModule("/src/lib/home/load-home.ts")) as typeof import("../home/load-home.ts");
      await seedCatalog(sql);
      await sql`update looktag_settings set extras_json = '{"seedContentEnabled":true}' where id = 'default'`;
      const counted = counting(sql);
      const looks = await loadPublicLooks(counted.sql);
      const home = await loadHomeLooks(counted.sql);
      assert.ok(looks.length > 0);
      assert.ok(looks.some((look) => look.creatorHandle));
      assert.equal(home.looks.length, looks.length);
      assert.deepEqual(home.looks, looks);
      const writes = counted.queries.filter(isWrite);
      assert.deepEqual(writes, []);
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("keeps a flat query count across repeated reads", async () => {
    const { pg, sql } = await openDb();
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { seedCatalog } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("./looks-shared.ts");
      const { loadPublicLooks } = (await vite.ssrLoadModule(
        "/src/lib/looks/public-read.ts",
      )) as typeof import("./public-read.ts");
      await seedCatalog(sql);
      await sql`update looktag_settings set extras_json = '{"seedContentEnabled":true}' where id = 'default'`;
      const counted = counting(sql);
      const perCall: number[] = [];
      for (let n = 0; n < 5; n += 1) {
        const before = counted.queries.length;
        await loadPublicLooks(counted.sql);
        perCall.push(counted.queries.length - before);
      }
      assert.ok(perCall.every((count) => count === perCall[0] && count > 0 && count <= 3), perCall.join(","));
      assert.ok(counted.queries.length <= 15, String(counted.queries.length));
      assert.deepEqual(counted.queries.filter(isWrite), []);
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("loads the seeded home page and looks read under 500ms", async () => {
    const { pg, sql } = await openDb();
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { seedCatalog } = (await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as typeof import("./looks-shared.ts");
      const { loadPublicLooks } = (await vite.ssrLoadModule(
        "/src/lib/looks/public-read.ts",
      )) as typeof import("./public-read.ts");
      const { loadHomeLooks } = (await vite.ssrLoadModule("/src/lib/home/load-home.ts")) as typeof import("../home/load-home.ts");
      await seedCatalog(sql);
      await sql`update looktag_settings set extras_json = '{"seedContentEnabled":true}' where id = 'default'`;
      const homeStarted = performance.now();
      const home = await loadHomeLooks(sql);
      const homeMs = performance.now() - homeStarted;
      const apiStarted = performance.now();
      const looks = await loadPublicLooks(sql);
      const apiMs = performance.now() - apiStarted;
      assert.ok(home.looks.length > 0);
      assert.equal(looks.length, home.looks.length);
      console.info(`[perf] home loader ${homeMs.toFixed(1)}ms, /api/v1/looks read ${apiMs.toFixed(1)}ms`);
      assert.ok(homeMs < 500, `home loader ${homeMs.toFixed(1)}ms`);
      assert.ok(apiMs < 500, `looks read ${apiMs.toFixed(1)}ms`);
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
