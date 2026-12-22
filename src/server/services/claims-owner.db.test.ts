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

async function seedUser(sql: Sql, id: string, handle: string, name: string) {
  await sql`
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    values (${id}, ${name}, ${`${handle}@example.com`}, true, now(), now())
  `;
  await sql`select username_save_profile(${id}, ${name}, ${handle}, '', '')`;
}

async function insertLook(
  sql: Sql,
  opts: { id: string; userId: string; title: string; published: boolean; createdAt: number },
) {
  await sql`
    insert into looks (
      id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
      pin_count, compared_count, retailer_count, published, created_at, updated_at
    ) values (
      ${opts.id}, ${opts.userId}, ${opts.title}, '', 'Creator',
      'https://img.thelooktag.com/test.jpg', '[]', '[]',
      0, 0, 0, ${opts.published}, ${opts.createdAt}, ${opts.createdAt}
    )
  `;
}

describe("claims-owner: owned looks, publish, and unpublish", () => {
  it("lists owned unpublished and published looks separately, scoped to the caller", async () => {
    const vite = await viteServer();
    const { pg, sql } = await openDb();
    try {
      const claimsOwner = await vite.ssrLoadModule("/src/server/services/claims-owner.ts");
      await seedUser(sql, "user-a", "alice", "Alice");
      await seedUser(sql, "user-b", "bob", "Bob");
      await insertLook(sql, { id: "look-a-pub-1", userId: "user-a", title: "A Pub 1", published: true, createdAt: 1000 });
      await insertLook(sql, { id: "look-a-pub-2", userId: "user-a", title: "A Pub 2", published: true, createdAt: 2000 });
      await insertLook(sql, { id: "look-a-draft", userId: "user-a", title: "A Draft", published: false, createdAt: 1500 });
      await insertLook(sql, { id: "look-b-pub", userId: "user-b", title: "B Pub", published: true, createdAt: 3000 });
      await insertLook(sql, { id: "look-b-draft", userId: "user-b", title: "B Draft", published: false, createdAt: 2500 });

      const mine = await claimsOwner.readOwnedLooks(sql, "user-a");
      assert.deepEqual(mine.published.map((l: { id: string }) => l.id), ["look-a-pub-2", "look-a-pub-1"]);
      assert.deepEqual(mine.unpublished.map((l: { id: string }) => l.id), ["look-a-draft"]);
      assert.equal(mine.published[0]?.creatorHandle, "alice");
      assert.equal(mine.unpublished[0]?.creatorHandle, "alice");
    } finally {
      await pg.close();
      await vite.close();
    }
  });

  it("unpublishes an owned published look, hides it from all public reads/saves, and allows re-publishing", async () => {
    const vite = await viteServer();
    const { pg, sql } = await openDb();
    try {
      const claimsOwner = await vite.ssrLoadModule("/src/server/services/claims-owner.ts");
      const looksSvc = await vite.ssrLoadModule("/src/server/services/looks.ts");
      const { isPublicError } = await vite.ssrLoadModule("/src/lib/errors/public-error.ts");
      const savesSvc = await vite.ssrLoadModule("/src/server/services/saves.ts");
      const looksShared = await vite.ssrLoadModule("/src/lib/looks/looks-shared.ts");

      await seedUser(sql, "user-a", "alice", "Alice");
      await seedUser(sql, "user-b", "bob", "Bob");
      await insertLook(sql, { id: "look-1", userId: "user-a", title: "Autumn Trench", published: true, createdAt: 1000 });

      // Save as user-b while published
      const savedBefore = await savesSvc.addSave(sql, "user-b", "look-1");
      assert.equal(savedBefore.status, "saved");
      assert.equal((await savesSvc.listSaves(sql, "user-b")).length, 1);
      assert.ok(await looksSvc.readLookById(sql, "look-1"));
      assert.equal(
        (await looksSvc.readPublicLookPage(sql, { limit: 20, cursor: null })).items.some((l: { id: string }) => l.id === "look-1"),
        true,
      );
      assert.equal((await looksSvc.readRankedCreators(sql)).some((c: { userId: string }) => c.userId === "user-a"), true);
      assert.equal((await looksShared.creatorPayload(sql, "user-a", { look: 10, pin: 2, compared: 1 }))?.looks.length, 1);

      // Unpublish
      const unpublished = await claimsOwner.unpublishOwnedLook(sql, "user-a", "look-1");
      assert.equal(unpublished.id, "look-1");
      assert.ok(unpublished.updatedAt > 1000);

      // Hidden from all public surfaces and saves
      assert.equal(await looksSvc.readLookById(sql, "look-1"), null);
      assert.equal(
        (await looksSvc.readPublicLookPage(sql, { limit: 20, cursor: null })).items.some((l: { id: string }) => l.id === "look-1"),
        false,
      );
      assert.equal((await looksSvc.readRankedCreators(sql)).some((c: { userId: string }) => c.userId === "user-a"), false);
      assert.equal((await looksShared.creatorPayload(sql, "user-a", { look: 10, pin: 2, compared: 1 }))?.looks.length, 0);
      assert.equal((await savesSvc.listSaves(sql, "user-b")).length, 0);

      // Still visible to owner as unpublished
      const ownedAfterUnpublish = await claimsOwner.readOwnedLooks(sql, "user-a");
      assert.deepEqual(ownedAfterUnpublish.unpublished.map((l: { id: string }) => l.id), ["look-1"]);
      assert.deepEqual(ownedAfterUnpublish.published.map((l: { id: string }) => l.id), []);
      assert.ok(await claimsOwner.readOwnedUnpublishedLook(sql, "user-a", "look-1"));

      // Re-publish
      const republished = await claimsOwner.publishOwnedLook(sql, "user-a", "look-1");
      assert.equal(republished.id, "look-1");
      assert.ok(await looksSvc.readLookById(sql, "look-1"));
      const ownedAfterRepublish = await claimsOwner.readOwnedLooks(sql, "user-a");
      assert.deepEqual(ownedAfterRepublish.published.map((l: { id: string }) => l.id), ["look-1"]);
      assert.deepEqual(ownedAfterRepublish.unpublished.map((l: { id: string }) => l.id), []);
    } finally {
      await pg.close();
      await vite.close();
    }
  });

  it("enforces ownership and state validation on unpublishOwnedLook", async () => {
    const vite = await viteServer();
    const { pg, sql } = await openDb();
    try {
      const claimsOwner = await vite.ssrLoadModule("/src/server/services/claims-owner.ts");
      const looksSvc = await vite.ssrLoadModule("/src/server/services/looks.ts");
      const { isPublicError } = await vite.ssrLoadModule("/src/lib/errors/public-error.ts");
      await seedUser(sql, "user-a", "alice", "Alice");
      await seedUser(sql, "user-b", "bob", "Bob");
      await insertLook(sql, { id: "look-pub", userId: "user-a", title: "Public Look", published: true, createdAt: 1000 });
      await insertLook(sql, { id: "look-draft", userId: "user-a", title: "Draft Look", published: false, createdAt: 1000 });

      // Another user cannot unpublish user-a's look (403)
      await assert.rejects(
        () => claimsOwner.unpublishOwnedLook(sql, "user-b", "look-pub"),
        (err: { status?: number; message?: string }) => isPublicError(err) && err.status === 403 && /own looks/i.test((err.message ?? "")),
      );
      // Verify it stayed published
      assert.ok(await looksSvc.readLookById(sql, "look-pub"));

      // Already unpublished look returns 400
      await assert.rejects(
        () => claimsOwner.unpublishOwnedLook(sql, "user-a", "look-draft"),
        (err: { status?: number; message?: string }) => isPublicError(err) && err.status === 400 && /already unpublished/i.test((err.message ?? "")),
      );

      // Missing look returns 404
      await assert.rejects(
        () => claimsOwner.unpublishOwnedLook(sql, "user-a", "nonexistent-look"),
        (err: { status?: number; message?: string }) => isPublicError(err) && err.status === 404,
      );
    } finally {
      await pg.close();
      await vite.close();
    }
  });

  it("keeps gallery_json when a claim moves the look to its owner", async () => {
    const { pg, sql } = await openDb();
    try {
      await seedUser(sql, "user-a", "alice", "Alice");
      const gallery = JSON.stringify([{ id: "back", imageSrc: "/looks/back.jpg", variants: null }]);
      await sql`
        insert into looks (
          id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
          pin_count, compared_count, retailer_count, published, created_at, updated_at, gallery_json
        ) values (
          ${"claim-look"}, ${"claim-placeholder"}, ${"Claimed coat"}, ${""}, ${"alice"},
          ${"/looks/cover.jpg"}, ${"[]"}, ${"[]"},
          ${0}, ${0}, ${0}, ${false}, ${1}, ${1}, ${gallery}
        )
      `;
      await sql`
        insert into look_claims (id, look_id, token_hash, target_email, target_handle, expires_at)
        values (${"claim-1"}, ${"claim-look"}, ${"hash-1"}, ${"alice@example.com"}, ${"alice"}, ${new Date(Date.now() + 86_400_000).toISOString()})
      `;
      const result = await sql<{ look_claim_complete: string }>`
        select look_claim_complete(${"hash-1"}, ${"user-a"}, ${"Alice"}, ${null}, ${true}, ${null})
      `;
      assert.equal(result[0]?.look_claim_complete, "ok");
      const rows = await sql<{ user_id: string; gallery_json: string }>`
        select user_id, gallery_json from looks where id = ${"claim-look"}
      `;
      assert.equal(rows[0]?.user_id, "user-a");
      assert.equal(rows[0]?.gallery_json, gallery);
    } finally {
      await pg.close();
    }
  });
});
