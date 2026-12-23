import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { openMemoryPglite, type EmbeddedDb } from "../../lib/providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../../lib/providers/db/types.ts";
import { insertShopClick, readCreatorInsights, recordLookView } from "./shop-clicks.ts";

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) text += `$${index + 1}${strings[index + 1] ?? ""}`;
    return (await pg.query<T>(text, values)).rows;
  }) as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows;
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

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15";

async function seedLook(sql: Sql, id: string, userId: string, published = true) {
  const tags = [
    { id: `${id}-p1`, name: "Wool coat", brand: "COS", url: "https://www.cos.com/coat" },
    { id: `${id}-p2`, name: "Boots", brand: "", url: "https://zalando.de/boots" },
  ];
  await sql`
    insert into looks (id, user_id, title, creator_name, image_src, tags_json, published, created_at, updated_at)
    values (${id}, ${userId}, ${`Look ${id}`}, 'Creator', '/img.jpg', ${JSON.stringify(tags)}, ${published}, 1, 1)
  `;
}

describe("shop clicks + look views (PGlite)", () => {
  it("records views with dedupe, bot and self-view exclusion, and scopes insights", async () => {
    const { pg, sql } = await openDb();
    try {
      await seedLook(sql, "a1", "alice");
      await seedLook(sql, "a2", "alice", false);
      await seedLook(sql, "b1", "bob");
      const session = "s".repeat(32);

      assert.equal(await recordLookView(sql, { lookId: "a1", sessionId: session, userAgent: UA }), true);
      assert.equal(await recordLookView(sql, { lookId: "a1", sessionId: session, userAgent: UA }), false, "refresh dedupe");
      assert.equal(await recordLookView(sql, { lookId: "a1", sessionId: "t".repeat(32), userAgent: UA }), true);
      assert.equal(await recordLookView(sql, { lookId: "a1", sessionId: "u".repeat(32), userAgent: "Googlebot/2.1" }), false, "bot");
      assert.equal(await recordLookView(sql, { lookId: "a1", sessionId: "v".repeat(32), userAgent: UA, viewerUserId: "alice" }), false, "self");
      assert.equal(await recordLookView(sql, { lookId: "a2", sessionId: session, userAgent: UA }), false, "unpublished");
      assert.equal(await recordLookView(sql, { lookId: "b1", sessionId: session, userAgent: UA, viewerUserId: "alice" }), true);

      const stored = await sql<{ session_hash: string }>`select session_hash from look_views`;
      assert.ok(stored.every((row) => /^[a-f0-9]{64}$/.test(row.session_hash)), "only hashes stored");

      const base = { creatorUserId: "alice", surface: "look_page" as const, viewerRegion: "DE" };
      await insertShopClick(sql, { ...base, lookId: "a1", pieceId: "a1-p1", retailerDomain: "cos.com", destinationUrl: "https://www.cos.com/coat" });
      await insertShopClick(sql, { ...base, lookId: "a1", pieceId: "a1-p1", retailerDomain: "cos.com", destinationUrl: "https://www.cos.com/coat", surface: "drawer" });
      await insertShopClick(sql, { ...base, lookId: "a1", pieceId: "a1-p2", retailerDomain: "zalando.de", destinationUrl: "https://zalando.de/boots", affiliateNetwork: "awin", clickRef: "ref1" });
      await insertShopClick(sql, { ...base, creatorUserId: "bob", lookId: "b1", pieceId: "b1-p1", retailerDomain: "cos.com", destinationUrl: "https://www.cos.com/coat" });

      const nullable = await sql<{ n: number }>`select count(*)::int as n from shop_clicks where affiliate_network is null and click_ref is null`;
      assert.equal(Number(nullable[0].n), 3);
      await assert.rejects(sql`insert into shop_clicks (id, look_id, piece_id, creator_user_id, destination_url, source_surface) values ('x', 'a1', 'p', 'alice', 'https://a.com', 'email')`);

      const alice = await readCreatorInsights(sql, "alice");
      assert.equal(alice.totalViews, 2);
      assert.equal(alice.totalShopClicks, 3);
      assert.deepEqual(alice.looks.map((look) => look.lookId), ["a1"], "unpublished + other creators excluded");
      assert.equal(alice.looks[0].topRetailer, "cos.com");
      assert.deepEqual(
        alice.pieces.map((piece) => [piece.pieceId, piece.label, piece.brand, piece.retailerDomain, piece.shopClicks]),
        [["a1-p1", "Wool coat", "COS", "cos.com", 2], ["a1-p2", "Boots", "", "zalando.de", 1]],
      );
      assert.ok(!JSON.stringify(alice).includes("b1"), "never leaks bob's looks");

      const bob = await readCreatorInsights(sql, "bob");
      assert.equal(bob.totalShopClicks, 1);
      assert.equal(bob.totalViews, 1);
      assert.deepEqual(await readCreatorInsights(sql, "nobody"), { totalViews: 0, totalShopClicks: 0, looks: [], pieces: [] });
    } finally {
      await pg.close();
    }
  });
});
