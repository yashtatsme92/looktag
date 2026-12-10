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

async function counts(sql: Sql) {
  const tables = ["looks", "fashion_labels", "fashion_collections", "fashion_styles", "seeded_items", "profiles"] as const;
  const out: Record<string, number> = {};
  for (const table of tables) {
    const rows = await sql.query<{ n: number }>(`select count(*)::int as n from ${table}`);
    out[table] = Number(rows[0]?.n ?? 0);
  }
  return out;
}

describe("batched catalog seed", () => {
  it("migrates existing seed image paths without changing edits and remains idempotent", async () => {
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
      await seedCatalog(sql);
      await pg.exec(`update looks set image_src = '/looks/custom.jpg' where id = (select id from looks where image_src like '%.webp' limit 1)`);
      const snapshot = async () => ({
        looks: (await pg.query("select id, image_src, tags_json from looks order by id")).rows,
        styles: (await pg.query("select id, image_src, images_json from fashion_styles order by id")).rows,
        ledger: (await pg.query("select kind, id from seeded_items order by kind, id")).rows,
      });
      const expected = await snapshot();
      await pg.exec(`
        update looks set image_src = replace(image_src, '.webp', '.jpg') where image_src like '/looks/%.webp';
        update fashion_styles set image_src = replace(image_src, '.webp', '.jpg'), images_json = replace(images_json, '.webp', '.jpg');
        update seeded_items set id = replace(id, '.webp', '.jpg') where kind = 'image' and id like '/looks/%.webp';
      `);
      await pg.exec(`insert into seeded_items (kind, id) values ('image', '/looks/amara-oatmeal-utility-knit.webp') on conflict do nothing`);
      for (const name of ["0022_seed_webp_images.sql", "0023_older_seed_webp_images.sql"]) {
        const migration = await readFile(path.join(process.cwd(), "migrations", name), "utf8");
        await pg.exec(migration);
        await pg.exec(migration);
      }
      await seedCatalog(toSql(pg));
      assert.deepEqual(await snapshot(), expected);
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("is idempotent and does not insert one row per query", async () => {
    const first = await openDb();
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
      const { ensureFashionLabels } = (await vite.ssrLoadModule(
        "/src/lib/labels/labels-shared.ts",
      )) as typeof import("../labels/labels-shared.ts");
      const { recordRepoSeedLedger } = (await vite.ssrLoadModule(
        "/src/lib/looks/seed-ledger.ts",
      )) as typeof import("./seed-ledger.ts");
      const { SEED_LABELS, SEED_LABEL_LOOKS, SEED_STYLES } = (await vite.ssrLoadModule(
        "/src/lib/labels/seed.ts",
      )) as typeof import("../labels/seed.ts");
      const { SEED_LOOKS } = (await vite.ssrLoadModule("/src/lib/looks/seed.ts")) as typeof import("./seed.ts");

      await seedCatalog(first.sql);
      const once = await counts(first.sql);
      await seedCatalog(toSql(first.pg));
      const twice = await counts(first.sql);
      assert.deepEqual(twice, once);
      assert.ok(once.looks > 0);
      assert.ok(once.fashion_labels > 0);
      assert.ok(once.seeded_items > SEED_LOOKS.length);

      const second = await openDb();
      const counted = counting(second.sql);
      await ensureFashionLabels(counted.sql);
      const labelQueries = counted.queries.length;
      const rowSteps = SEED_LABELS.length + SEED_LABEL_LOOKS.length + SEED_STYLES.length;
      assert.ok(labelQueries <= 24, `ensureFashionLabels issued ${labelQueries} queries`);
      assert.ok(labelQueries < rowSteps, `ensureFashionLabels issued ${labelQueries} queries for ${rowSteps} rows`);
      const ledgerAt = counted.queries.length;
      await recordRepoSeedLedger(counted.sql);
      const ledgerQueries = counted.queries.length - ledgerAt;
      assert.ok(ledgerQueries <= 5, `recordRepoSeedLedger issued ${ledgerQueries} queries`);
      assert.ok(ledgerQueries < SEED_LOOKS.length, `recordRepoSeedLedger issued ${ledgerQueries} queries`);
      await second.pg.close();
    } finally {
      await vite.close();
      await first.pg.close();
    }
  });
});
