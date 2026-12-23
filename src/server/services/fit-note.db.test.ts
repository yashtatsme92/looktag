import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { createServer } from "vite";
import { openMemoryPglite, type EmbeddedDb } from "../../lib/providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../../lib/db.ts";
import type { Look, ProductTag } from "../../lib/looks/types.ts";
import type { LookRow } from "../../lib/looks/looks-shared.ts";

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
  const names = (await readdir(path.join(process.cwd(), "migrations"))).filter((name) => name.endsWith(".sql"));
  const files = new Map<string, string>();
  for (const name of names) {
    files.set(name, await readFile(path.join(process.cwd(), "migrations", name), "utf8"));
  }
  for (const file of pendingMigrations([...files.keys()], [])) {
    const source = files.get(file.name);
    if (source) await pg.exec(source);
  }
  return { pg, sql: toSql(pg) };
}

function pin(partial: Partial<ProductTag> = {}): ProductTag {
  return {
    id: "pin-fit",
    x: 42,
    y: 48,
    name: "Wool coat",
    brand: "COS",
    price: "",
    currency: "EUR",
    url: "https://www.cos.com/coat",
    retailerId: "cos",
    ...partial,
  };
}

function look(partial: Partial<Look> = {}): Look {
  return {
    id: "look-fit-note",
    userId: "creator-fit",
    title: "Fit look",
    caption: "",
    creator: "Maya",
    imageSrc: "/looks/sunday-coat.webp",
    createdAt: 1,
    updatedAt: 1,
    tags: [pin()],
    ...partial,
  };
}

describe("fit note persistence", () => {
  it("stores a trimmed note, clears blanks to omitted, and reads older pins without the field", async () => {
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
      const { persistLook } = (await vite.ssrLoadModule(
        "/src/server/services/look-writes.ts",
      )) as typeof import("./look-writes.ts");
      const { parseLook } = (await vite.ssrLoadModule(
        "/src/lib/looks/looks-shared.ts",
      )) as typeof import("../../lib/looks/looks-shared.ts");

      const saved = await persistLook(sql, "creator-fit", look({ tags: [pin({ fitNote: "  Size S, runs oversized  " })] }));
      assert.equal(saved.tags[0]?.fitNote, "Size S, runs oversized");

      const rows = await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, moods_json, tags_json, created_at, updated_at
        from looks where id = ${"look-fit-note"}
      `;
      const stored = JSON.parse(rows[0]!.tags_json) as ProductTag[];
      assert.equal(stored[0]?.fitNote, "Size S, runs oversized");
      assert.equal(parseLook(rows[0]!).tags[0]?.fitNote, "Size S, runs oversized");

      const cleared = await persistLook(
        sql,
        "creator-fit",
        look({ tags: [pin({ fitNote: "   " })], createdAt: saved.createdAt }),
      );
      assert.equal(cleared.tags[0]?.fitNote, undefined);
      const clearedRows = await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, moods_json, tags_json, created_at, updated_at
        from looks where id = ${"look-fit-note"}
      `;
      const clearedStored = JSON.parse(clearedRows[0]!.tags_json) as ProductTag[];
      assert.equal("fitNote" in (clearedStored[0] ?? {}), false);

      await sql`
        update looks set tags_json = ${JSON.stringify([pin()])} where id = ${"look-fit-note"}
      `;
      const legacy = await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, moods_json, tags_json, created_at, updated_at
        from looks where id = ${"look-fit-note"}
      `;
      assert.equal(parseLook(legacy[0]!).tags[0]?.fitNote, undefined);

      await assert.rejects(
        () => persistLook(sql, "creator-fit", look({ id: "look-fit-long", tags: [pin({ fitNote: "a".repeat(121) })] })),
        /120 characters/,
      );
    } finally {
      await vite.close();
      await pg.close();
    }
  });
});
