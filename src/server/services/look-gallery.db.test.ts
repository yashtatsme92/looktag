import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createServer } from "vite";
import sharp from "sharp";
import { openMemoryPglite, type EmbeddedDb } from "../../lib/providers/db/pglite.ts";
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

async function memory() {
  const pg = await openMemoryPglite();
  await pg.exec(`
    create table looks (
      id text primary key,
      user_id text not null,
      title text not null,
      caption text not null default '',
      creator_name text not null default '',
      image_src text not null,
      image_variants_json text,
      moods_json text not null default '[]',
      tags_json text not null default '[]',
      created_at bigint not null,
      updated_at bigint not null,
      collection_id text,
      crop_json text,
      credit_text text,
      gallery_json text,
      pin_count integer not null default 0,
      compared_count integer not null default 0,
      retailer_count integer not null default 0,
      published boolean not null default true
    )
  `);
  return { pg, sql: toSql(pg) };
}

async function jpeg(color: { r: number; g: number; b: number }) {
  const bytes = await sharp({ create: { width: 24, height: 32, channels: 3, background: color } }).jpeg().toBuffer();
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

async function walk(dir: string): Promise<string[]> {
  const found: string[] = [];
  async function visit(current: string, prefix: string) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await visit(path.join(current, entry.name), rel);
      else if (!entry.name.endsWith(".type") && !entry.name.endsWith(".cache")) found.push(rel);
    }
  }
  await visit(dir, "");
  return found.sort();
}

describe("replaceLookGallery", () => {
  it("adds, reorders, removes, and swaps the cover without re-encoding", async () => {
    const vite = await viteServer();
    const root = await mkdtemp(path.join(tmpdir(), "looktag-gallery-"));
    const { pg, sql } = await memory();
    try {
      const storage = await vite.ssrLoadModule("/src/lib/providers/storage/local.ts");
      const gallery = await vite.ssrLoadModule("/src/server/services/look-gallery.ts");
      const store = storage.localStorage(path.join(root, "storage"));
      await sql`
        insert into looks (id, user_id, title, image_src, tags_json, created_at, updated_at, pin_count)
        values (${"look-1"}, ${"user-1"}, ${"Coat"}, ${"/cover.jpg"}, ${JSON.stringify([{ id: "pin", x: 1, y: 1, name: "Coat", brand: "", price: "", currency: "EUR", url: "https://shop.example/coat", retailerId: "" }])}, ${1}, ${1}, ${1})
      `;
      const first = await jpeg({ r: 10, g: 20, b: 30 });
      const added = await gallery.replaceLookGallery(sql, "user-1", "look-1", { slides: [{ imageSrc: first }] }, { store });
      assert.equal(added.gallery?.length, 1);
      const slideId = added.gallery?.[0]?.id;
      assert.ok(slideId);
      const keysBefore = JSON.stringify(added.gallery?.[0]?.images ?? {});
      const second = await jpeg({ r: 200, g: 10, b: 10 });
      const both = await gallery.replaceLookGallery(
        sql,
        "user-1",
        "look-1",
        { slides: [{ imageSrc: second }, { id: slideId }] },
        { store },
      );
      assert.equal(both.gallery?.length, 2);
      assert.equal(both.gallery?.[1]?.id, slideId);
      const removed = await gallery.replaceLookGallery(sql, "user-1", "look-1", { slides: [{ id: slideId }] }, { store });
      assert.equal(removed.gallery?.length, 1);
      const swapped = await gallery.replaceLookGallery(
        sql,
        "user-1",
        "look-1",
        { slides: [{ id: slideId }], heroSlideId: slideId, pins: "clear" },
        { store },
      );
      assert.equal(swapped.tags.length, 0);
      assert.equal(swapped.gallery?.[0]?.id, slideId);
      assert.equal(JSON.stringify(swapped.images ?? {}), keysBefore);
      assert.equal(swapped.gallery?.[0]?.images, undefined);
      assert.notEqual(swapped.imageSrc, "/cover.jpg");
      const before = await walk(root);
      await assert.rejects(
        () => gallery.replaceLookGallery(sql, "user-1", "look-1", { slides: [{ imageSrc: second }, { id: "missing-slide" }] }, { store }),
        /not on this look/,
      );
      assert.deepEqual(await walk(root), before);
    } finally {
      await pg.close();
      await vite.close();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deleteLookPhotoSet removes gallery objects", async () => {
    const vite = await viteServer();
    const root = await mkdtemp(path.join(tmpdir(), "looktag-gallery-del-"));
    try {
      const storage = await vite.ssrLoadModule("/src/lib/providers/storage/local.ts");
      const photos = await vite.ssrLoadModule("/src/lib/looks/photo-store.server.ts");
      const store = storage.localStorage(path.join(root, "storage"));
      await store.put("looks/gallery/original.jpg", Buffer.from("abc"), "image/jpeg");
      const gallery = JSON.stringify([{
        id: "g1",
        imageSrc: "/g.jpg",
        variants: { hash: "h", prefix: "looks/gallery", width: 1, height: 1, files: [], original: { key: "looks/gallery/original.jpg", contentType: "image/jpeg", w: 1, h: 1 } },
      }]);
      await photos.deleteLookPhotoSet(null, gallery, store);
      assert.equal(await store.get("looks/gallery/original.jpg"), null);
    } finally {
      await vite.close();
      await rm(root, { recursive: true, force: true });
    }
  });
});
