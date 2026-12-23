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

async function setSeedContent(sql: Sql, enabled: boolean) {
  const rows = await sql<{ extras_json: string | null }>`
    select extras_json from looktag_settings where id = 'default' limit 1
  `;
  const extras = rows[0]?.extras_json ? (JSON.parse(rows[0].extras_json) as Record<string, unknown>) : {};
  extras.seedContentEnabled = enabled;
  await sql`update looktag_settings set extras_json = ${JSON.stringify(extras)} where id = 'default'`;
}

describe("seed content server filters", () => {
  it("hides seed and House demo content when the flag is off and restores it when on", async () => {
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
      const { loadPublicLooks } = (await vite.ssrLoadModule("/src/lib/looks/public-read.ts")) as typeof import("./public-read.ts");
      const looks = (await vite.ssrLoadModule("/src/server/services/looks.ts")) as typeof import("../../server/services/looks.ts");
      const profiles = (await vite.ssrLoadModule("/src/server/services/profiles.ts")) as typeof import("../../server/services/profiles.ts");
      await seedCatalog(sql);
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${"user-ada"}, ${"Ada"}, ${"ada@example.com"}, ${true}, now(), now())
      `;
      await sql`
        insert into profiles (user_id, display_name, handle, city, bio)
        values (${"user-ada"}, ${"Ada"}, ${"ada-lovelace"}, ${""}, ${""})
      `;
      await sql`
        insert into looks (
          id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
          pin_count, compared_count, retailer_count, published, created_at, updated_at
        ) values (
          ${"live-look"}, ${"user-ada"}, ${"Live coat"}, ${""}, ${"Ada"}, ${"/looks/sunday-coat.webp"},
          ${"[]"}, ${"[]"}, 0, 0, 0, true, ${Date.now()}, ${Date.now()}
        )
      `;

      await setSeedContent(sql, false);
      const hidden = await loadPublicLooks(sql);
      assert.equal(hidden.some((look) => look.id.startsWith("seed-") || look.id.startsWith("house-")), false);
      assert.equal(hidden.some((look) => look.id === "live-look"), true);
      assert.equal(await looks.readLookById(sql, "seed-sunday-coat"), null);
      assert.equal(await looks.readLookById(sql, "house-noir-column"), null);
      assert.equal((await looks.readLookById(sql, "live-look"))?.id, "live-look");
      assert.equal(await profiles.readCreator(sql, "seed-maya-chen"), null);
      assert.equal(await profiles.readCreator(sql, "editorial"), null);
      assert.equal((await profiles.readCreator(sql, "user-ada"))?.creator.handle, "ada-lovelace");
      const rankedHidden = await looks.readRankedCreators(sql);
      assert.equal(rankedHidden.some((row) => row.userId.startsWith("seed-") || row.userId === "editorial"), false);

      await setSeedContent(sql, true);
      const shown = await loadPublicLooks(sql);
      assert.equal(shown.some((look) => look.id === "seed-sunday-coat"), true);
      assert.equal(shown.some((look) => look.id === "house-noir-column"), true);
      assert.equal(shown.some((look) => look.id === "live-look"), true);
      assert.equal((await looks.readLookById(sql, "seed-sunday-coat"))?.id, "seed-sunday-coat");
      assert.equal((await looks.readLookById(sql, "house-noir-column"))?.id, "house-noir-column");
      assert.ok(await profiles.readCreator(sql, "seed-maya-chen"));
      assert.ok(await profiles.readCreator(sql, "editorial"));
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
