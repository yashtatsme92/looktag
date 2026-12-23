import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { openMemoryPglite, type EmbeddedDb } from "../../lib/providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../../lib/providers/db/types.ts";
import { createServer } from "vite";
import { createReportLimiter } from "../../lib/ugc/rate-limit.ts";
import { addBlock, createReport, listAdminReports, listBlocks, patchAdminReport, removeBlock } from "./ugc.ts";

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

async function openDb(): Promise<Sql> {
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
  return toSql(pg);
}

async function insertUser(sql: Sql, id: string) {
  await sql`
    insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
    values (${id}, ${id}, ${`${id}@example.com`}, true, now(), now())
  `;
  await sql`insert into profiles (user_id, display_name, handle) values (${id}, ${id}, ${id})`;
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

describe("ugc reports, blocks, and feed filtering", () => {
  let sql: Sql;

  before(async () => {
    sql = await openDb();
    await insertUser(sql, "user-a");
    await insertUser(sql, "user-b");
    await insertLook(sql, "look-a", "user-a");
    await insertLook(sql, "look-b", "user-b");
  });

  it("stores a valid report and rejects a bad payload", async () => {
    const limiter = createReportLimiter();
    const invalid = await createReport(sql, "user-a", { target_type: "house", target_id: "look-b", reason: "spam" }, limiter);
    assert.equal(invalid.status, "invalid");
    const missing = await createReport(sql, "user-a", { target_type: "look", target_id: "no-such", reason: "spam" }, limiter);
    assert.equal(missing.status, "missing");
    const ok = await createReport(
      sql,
      "user-a",
      { target_type: "look", target_id: "look-b", reason: "spam", details: "copied" },
      limiter,
    );
    assert.equal(ok.status, "ok");
    if (ok.status === "ok") {
      assert.equal(ok.report.targetId, "look-b");
      assert.equal(ok.report.status, "open");
    }
  });

  it("rejects a self-block and hides blocked authors from the signed-in feed", async () => {
    const self = await addBlock(sql, "user-a", { user_id: "user-a" });
    assert.equal(self.status, "self");
    const blocked = await addBlock(sql, "user-a", { user_id: "user-b" });
    assert.equal(blocked.status, "ok");
    assert.deepEqual(await listBlocks(sql, "user-a"), ["user-b"]);

    const vite = await createServer({
      configFile: false,
      root: process.cwd(),
      resolve: { alias: { "@": path.join(process.cwd(), "src") } },
      server: { middlewareMode: true },
      appType: "custom",
      logLevel: "silent",
    });
    try {
      const { loadPublicLooks } = (await vite.ssrLoadModule("/src/lib/looks/public-read.ts")) as typeof import("../../lib/looks/public-read.ts");
      const looks = (await vite.ssrLoadModule("/src/server/services/looks.ts")) as typeof import("./looks.ts");
      const guest = await loadPublicLooks(sql);
      assert.equal(guest.some((look) => look.id === "look-b"), true);
      const viewer = await loadPublicLooks(sql, "user-a");
      assert.equal(viewer.some((look) => look.id === "look-b"), false);
      assert.equal(viewer.some((look) => look.id === "look-a"), true);

      const list = await looks.readPublicLookList(sql, "user-a");
      assert.equal(list.some((look) => look.id === "look-b"), false);
      const page = await looks.readPublicLookPage(sql, { limit: 20, cursor: null, viewerUserId: "user-a" });
      assert.equal(page.items.some((look) => look.id === "look-b"), false);
    } finally {
      await vite.close();
    }

    await removeBlock(sql, "user-a", "user-b");
    assert.deepEqual(await listBlocks(sql, "user-a"), []);
  });

  it("lets an admin resolve a report and hide the look", async () => {
    const limiter = createReportLimiter();
    const created = await createReport(sql, "user-a", { target_type: "look", target_id: "look-b", reason: "other" }, limiter);
    assert.equal(created.status, "ok");
    if (created.status !== "ok") return;
    const open = await listAdminReports(sql, "open");
    assert.equal(open.some((report) => report.id === created.report.id), true);
    const patched = await patchAdminReport(sql, "admin-1", created.report.id, { status: "resolved", hideLook: true });
    assert.equal(patched.status, "ok");
    const published = await sql<{ published: boolean }>`select published from looks where id = 'look-b'`;
    assert.equal(published[0]?.published, false);
  });
});
