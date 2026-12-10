import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { createServer } from "vite";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../db.ts";
import type { LookRow } from "./looks-shared.ts";
import { backfillLookCrops } from "../../../scripts/backfill-look-crops.mjs";

const SEED_LEDGER_MIGRATIONS = new Set([
  "0011_seeded_items.sql",
  "0012_backfill_creator_seeded_items.sql",
  "0022_seed_webp_images.sql",
  "0023_older_seed_webp_images.sql",
]);

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => {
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

async function openDb(includeSeedLedger = true) {
  const pg = await openMemoryPglite();
  await pg.waitReady;
  const names = (await readdir(path.join(process.cwd(), "migrations"))).filter((name) =>
    name.endsWith(".sql"),
  );
  const files = new Map<string, string>();
  for (const name of names) {
    files.set(name, await readFile(path.join(process.cwd(), "migrations", name), "utf8"));
  }
  const migrations = [...files.keys()].filter(
    (name) => includeSeedLedger || !SEED_LEDGER_MIGRATIONS.has(name),
  );
  for (const file of pendingMigrations(migrations, [])) {
    const source = files.get(file.name);
    if (source) await pg.exec(source);
  }
  return { pg, sql: toSql(pg) };
}

describe("editorial look seeding", () => {
  it("preserves old rows, records deletions, and seeds each database independently", async () => {
    const databases = [await openDb()];
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { insertLookRow, parseLook, seedCatalog, creatorPayload } = (await vite.ssrLoadModule(
        "/src/lib/looks/looks-shared.ts",
      )) as typeof import("./looks-shared.ts");
      const { EDITORIAL_USER_ID } = (await vite.ssrLoadModule(
        "/src/lib/looks/types.ts",
      )) as typeof import("./types.ts");
      const { SEED_LOOKS } = (await vite.ssrLoadModule(
        "/src/lib/looks/seed.ts",
      )) as typeof import("./seed.ts");
      const { SEED_LABEL_LOOKS } = (await vite.ssrLoadModule(
        "/src/lib/labels/seed.ts",
      )) as typeof import("../labels/seed.ts");
      const { pg, sql } = databases[0]!;
      assert.deepEqual(await sql`select id from seeded_items`, []);
      const existing = SEED_LOOKS[0];
      assert.ok(existing);
      await insertLookRow(sql, existing, EDITORIAL_USER_ID);
      await sql`
        update looks
        set title = 'Edited editorial title', caption = 'Edited editorial caption'
        where id = ${existing.id}
      `;
      const before = await sql`select * from looks where id = ${existing.id}`;

      await seedCatalog(sql);
      await backfillLookCrops(sql);
      const seedIds = new Set(SEED_LOOKS.map((look) => look.id));
      const afterFirstSeed = (await sql`select * from looks order by id`).filter((row) => seedIds.has(String(row.id)));
      assert.equal(afterFirstSeed.length, SEED_LOOKS.length);
      assert.deepEqual(
        afterFirstSeed.map((row) => row.id),
        SEED_LOOKS.map((look) => look.id).sort(),
      );
      for (const look of SEED_LOOKS) {
        assert.equal(afterFirstSeed.find((row) => row.id === look.id)?.user_id, look.userId);
      }
      const migratedExisting = afterFirstSeed.find((row) => row.id === existing.id);
      assert.ok(migratedExisting?.crop_json);
      assert.deepEqual(migratedExisting, { ...before[0], crop_json: migratedExisting.crop_json, user_id: existing.userId });

      const weights = { look: 1, pin: 1, compared: 1 };
      for (const userId of [...new Set(SEED_LOOKS.map((look) => look.userId))]) {
        const payload = await creatorPayload(sql, userId, weights);
        assert.ok(payload, userId);
        assert.ok(payload.looks.length > 0, userId);
      }
      const editorial = await creatorPayload(sql, EDITORIAL_USER_ID, weights);
      assert.ok(editorial);
      assert.equal(editorial.creator.displayName, "Editorial");
      assert.equal(editorial.creator.handle, "editorial2");

      await seedCatalog(toSql(pg));
      await backfillLookCrops(toSql(pg));
      const afterSecondSeed = (await sql`select * from looks order by id`).filter((row) => seedIds.has(String(row.id)));
      assert.deepEqual(afterSecondSeed, afterFirstSeed);

      const deleted = SEED_LOOKS[1];
      assert.ok(deleted);
      await sql`delete from looks where id = ${deleted.id}`;
      await seedCatalog(toSql(pg));
      await backfillLookCrops(toSql(pg));
      const afterDeleteReseed = (await sql`select id from looks order by id`).filter((row) => seedIds.has(String(row.id)));
      assert.equal(afterDeleteReseed.length, SEED_LOOKS.length - 1);
      assert.equal(afterDeleteReseed.some((row) => row.id === deleted.id), false);

      const crop = { x: 0.2, y: 0.1, w: 0.5, h: 0.75 };
      const cropLook = { ...existing, id: "crop-roundtrip", crop };
      await insertLookRow(sql, cropLook, EDITORIAL_USER_ID);
      const cropRows = await sql`
        select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
               created_at, updated_at, collection_id, crop_json
        from looks where id = ${cropLook.id}
      `;
      assert.deepEqual(parseLook(cropRows[0] as LookRow).crop, crop);

      databases.push(await openDb(), await openDb());
      await Promise.all(
        databases.slice(1).map(async ({ sql: otherSql }) => {
          await seedCatalog(otherSql);
          await backfillLookCrops(otherSql);
        }),
      );
      for (const { sql: otherSql } of databases.slice(1)) {
        const rows = (await otherSql`select id, user_id from looks order by id`).filter((row) =>
          seedIds.has(String(row.id)),
        );
        assert.equal(rows.length, SEED_LOOKS.length);
        assert.ok(rows.every((row) => String(row.user_id).startsWith("seed-")));
      }
    } finally {
      await vite.close();
      await Promise.all(databases.map(({ pg }) => pg.close()));
    }
  });

  it("upgrades a legacy database without restoring a deleted original seed", async () => {
    const { pg, sql } = await openDb(false);
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { insertLookRow, seedCatalog } = (await vite.ssrLoadModule(
        "/src/lib/looks/looks-shared.ts",
      )) as typeof import("./looks-shared.ts");
      const { EDITORIAL_USER_ID } = (await vite.ssrLoadModule(
        "/src/lib/looks/types.ts",
      )) as typeof import("./types.ts");
      const { SEED_LOOKS } = (await vite.ssrLoadModule(
        "/src/lib/looks/seed.ts",
      )) as typeof import("./seed.ts");
      const legacyLooks = SEED_LOOKS.slice(0, 6);
      const deleted = legacyLooks[2]!;
      for (const look of legacyLooks) {
        await insertLookRow(sql, look, EDITORIAL_USER_ID);
      }
      await sql`delete from looks where id = ${deleted.id}`;
      const existingRows = await sql`
        select * from looks where user_id = ${EDITORIAL_USER_ID} order by id
      `;

      const migration = await readFile(
        path.join(process.cwd(), "migrations/0011_seeded_items.sql"),
        "utf8",
      );
      await pg.exec(migration);
      const ledgerBeforeRerun = await sql`
        select kind, id, seeded_at from seeded_items order by kind, id
      `;
      assert.equal(ledgerBeforeRerun.length, legacyLooks.length);
      await pg.exec(migration);
      assert.deepEqual(
        await sql`select kind, id, seeded_at from seeded_items order by kind, id`,
        ledgerBeforeRerun,
      );

      await seedCatalog(sql);
      await backfillLookCrops(sql);
      const seedIds = new Set(SEED_LOOKS.map((look) => look.id));
      const afterUpgrade = (await sql`select * from looks order by id`).filter((row) => seedIds.has(String(row.id)));
      assert.equal(afterUpgrade.length, SEED_LOOKS.length - 1);
      assert.equal(afterUpgrade.some((row) => row.id === deleted.id), false);
      assert.equal(
        afterUpgrade.filter((row) => !legacyLooks.some((look) => look.id === row.id)).length,
        SEED_LOOKS.length - legacyLooks.length,
      );
      for (const row of existingRows) {
        const migrated = afterUpgrade.find((candidate) => candidate.id === row.id);
        const expectedUser = SEED_LOOKS.find((look) => look.id === row.id)?.userId;
        assert.equal(migrated?.user_id, expectedUser);
        assert.ok(migrated?.crop_json);
        assert.deepEqual({ ...migrated, crop_json: row.crop_json, user_id: row.user_id }, row);
      }

      await seedCatalog(toSql(pg));
      await backfillLookCrops(toSql(pg));
      assert.deepEqual(
        (await sql`select * from looks order by id`).filter((row) => seedIds.has(String(row.id))),
        afterUpgrade,
      );
    } finally {
      await vite.close();
      await pg.close();
    }
  });

  it("backfills only existing creator seeds and preserves a later deletion", async () => {
    const { pg, sql } = await openDb(false);
    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { insertLookRow, seedCatalog } = (await vite.ssrLoadModule(
        "/src/lib/looks/looks-shared.ts",
      )) as typeof import("./looks-shared.ts");
      const { EDITORIAL_USER_ID } = (await vite.ssrLoadModule(
        "/src/lib/looks/types.ts",
      )) as typeof import("./types.ts");
      const { SEED_LOOKS } = (await vite.ssrLoadModule(
        "/src/lib/looks/seed.ts",
      )) as typeof import("./seed.ts");

      const seedLedgerMigration = await readFile(
        path.join(process.cwd(), "migrations/0011_seeded_items.sql"),
        "utf8",
      );
      const creatorSeedMigration = await readFile(
        path.join(process.cwd(), "migrations/0012_backfill_creator_seeded_items.sql"),
        "utf8",
      );
      await pg.exec(seedLedgerMigration);

      const missingDuringBackfill = SEED_LOOKS[6]!;
      for (const look of SEED_LOOKS) {
        if (look.id !== missingDuringBackfill.id) {
          await insertLookRow(sql, look, EDITORIAL_USER_ID);
        }
      }
      await pg.exec(creatorSeedMigration);

      const backfilledIds = await sql<{ id: string }>`
        select id from seeded_items where kind = 'editorial_look' order by id
      `;
      // 0012 is a one-time historical list. Later seed looks are added by seedCatalog, not this migration.
      const historicalCreatorIds = [
        "seed-slow-knit",
        "seed-earth-layers",
        "seed-soft-cardigan",
        "seed-brown-study",
        "seed-nora-camel-grey",
        "seed-nora-quiet-office",
        "seed-nora-black-satin",
        "seed-nora-tofu-denim",
        "seed-ines-ruby-hour",
        "seed-ines-emerald-cocktail",
        "seed-ines-midnight-champagne",
        "seed-ines-velvet-soiree",
        "seed-tobias-park-walk",
        "seed-tobias-quiet-office-cord",
        "seed-tobias-raw-denim-sunday",
        "seed-tobias-wax-merino",
        "seed-amara-oatmeal-utility-knit",
        "seed-amara-charcoal-fleece-pleats",
        "seed-amara-oat-cardigan-wide-denim",
        "seed-amara-quilted-cord-commute",
        "seed-leo-black-tie-minimal",
        "seed-leo-midnight-navy",
        "seed-leo-bordeaux-supper-club",
        "seed-leo-black-on-black",
        "seed-sofia-breton-weekend",
        "seed-sofia-dune-path-midi",
        "seed-sofia-sardine-blue-set",
        "seed-sofia-sun-bleached-linen",
      ];
      assert.deepEqual(
        backfilledIds.map((row) => row.id),
        historicalCreatorIds.filter((id) => id !== missingDuringBackfill.id).sort(),
      );

      await seedCatalog(sql);
      const seedIds = new Set(SEED_LOOKS.map((look) => look.id));
      const allLooks = (await sql<{ id: string; user_id: string }>`select id, user_id from looks order by id`).filter(
        (row) => seedIds.has(row.id),
      );
      const ledgerBeforeDelete = await sql`
        select kind, id, seeded_at from seeded_items order by kind, id
      `;
      assert.deepEqual(
        allLooks.map((row) => row.id),
        SEED_LOOKS.map((look) => look.id).sort(),
      );
      assert.ok(allLooks.every((row) => row.user_id.startsWith("seed-")));
      assert.equal(
        ledgerBeforeDelete.filter((row) => row.kind === "editorial_look").length,
        SEED_LOOKS.length,
      );
      const { SEED_LABEL_LOOKS } = (await vite.ssrLoadModule(
        "/src/lib/labels/seed.ts",
      )) as typeof import("../labels/seed.ts");
      assert.equal(
        ledgerBeforeDelete.filter((row) => row.kind === "house_look").length,
        SEED_LABEL_LOOKS.length,
      );

      const deleted = SEED_LOOKS[10]!;
      await sql`delete from looks where id = ${deleted.id}`;
      await seedCatalog(toSql(pg));
      assert.equal(
        (await sql`select id from looks where id = ${deleted.id}`).length,
        0,
      );

      await pg.exec(creatorSeedMigration);
      assert.deepEqual(
        await sql`select kind, id, seeded_at from seeded_items order by kind, id`,
        ledgerBeforeDelete,
      );
      await seedCatalog(toSql(pg));
      assert.equal(
        (await sql`select id from looks where id = ${deleted.id}`).length,
        0,
      );
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
