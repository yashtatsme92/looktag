import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer as createVite } from "vite";
import { randomBytes } from "node:crypto";

let vite;
let base;
let sql;

const rowInsert = `insert into looks (
  id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
  pin_count, compared_count, retailer_count, published, created_at, updated_at,
  collection_id, crop_json
) values ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, 0, $9, $10, $10, null, null)`;

async function insertLook(id, { published, tags = [], createdAt = Date.now() }) {
  await sql.query(rowInsert, [
    id,
    `api-test-${id}`,
    `API test ${id}`,
    "test caption",
    "API test",
    "/looks/sunday-coat.webp",
    "[]",
    JSON.stringify(tags),
    published,
    createdAt,
  ]);
}

describe("public looks HTTP API", { concurrency: 1 }, () => {
  before(async () => {
    process.env.DB_PROVIDER = "pglite";
    process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
    vite = await createVite({
      server: { host: "127.0.0.1", port: 0 },
      logLevel: "silent",
    });
    const database = await vite.ssrLoadModule("/src/lib/db.ts");
    sql = await database.getSql();
    await vite.listen();
    const address = vite.httpServer.address();
    base = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await vite?.close();
  });

  it("omits unpublished looks and returns 404 for their detail route", async () => {
    const id = `api-unpublished-${randomBytes(8).toString("hex")}`;
    await insertLook(id, { published: false });

    const feed = await fetch(`${base}/api/v1/looks`);
    assert.equal(feed.status, 200);
    assert.equal(feed.headers.get("cache-control"), "no-store");
    assert.equal((await feed.json()).some((look) => look.id === id), false);

    const detail = await fetch(`${base}/api/v1/looks/${id}`);
    assert.equal(detail.status, 404);
    assert.equal(detail.headers.get("cache-control"), "no-store");
    assert.deepEqual(await detail.json(), { error: "Not found" });

    await sql.query("update looktag_settings set labels_enabled = $1", [false]);
    const labelsDisabledFeed = await fetch(`${base}/api/v1/looks`);
    assert.equal(labelsDisabledFeed.status, 200);
    assert.equal(
      (await labelsDisabledFeed.json()).some((look) => look.id === id),
      false,
    );
    await sql.query("update looktag_settings set labels_enabled = $1", [true]);
  });

  it("skips malformed public looks in the feed and returns a no-store JSON error for detail", async () => {
    const id = `api-malformed-${randomBytes(8).toString("hex")}`;
    await insertLook(id, { published: true, tags: [{ id: "incomplete-pin" }] });

    const feed = await fetch(`${base}/api/v1/looks`);
    assert.equal(feed.status, 200);
    assert.equal(feed.headers.get("cache-control"), "no-store");
    assert.equal((await feed.json()).some((look) => look.id === id), false);

    const detail = await fetch(`${base}/api/v1/looks/${id}`);
    assert.equal(detail.status, 500);
    assert.equal(detail.headers.get("content-type"), "application/json");
    assert.equal(detail.headers.get("cache-control"), "no-store");
    assert.deepEqual(await detail.json(), { error: "Unable to serialize look" });
  });

  it("keeps the legacy array and pages with a cursor", async () => {
    const aheadId = `api-page-ok-${randomBytes(4).toString("hex")}`;
    const malformedId = `api-page-bad-${randomBytes(4).toString("hex")}`;
    await insertLook(aheadId, { published: true, createdAt: 9_000_000_000_003 });
    await insertLook(malformedId, {
      published: true,
      tags: [{ id: "incomplete-pin" }],
      createdAt: 9_000_000_000_002,
    });

    const legacyResponse = await fetch(`${base}/api/v1/looks`);
    assert.equal(legacyResponse.status, 200);
    const legacy = await legacyResponse.json();
    assert.ok(Array.isArray(legacy));
    assert.ok(legacy.length > 2);
    assert.equal(legacy.some((look) => look.id === malformedId), false);
    assert.equal(legacy.some((look) => look.id === aheadId), true);

    const firstResponse = await fetch(`${base}/api/v1/looks?limit=2`);
    assert.equal(firstResponse.status, 200);
    assert.equal(firstResponse.headers.get("cache-control"), "no-store");
    const first = await firstResponse.json();
    assert.equal(first.items.length, 2);
    assert.equal(typeof first.nextCursor, "string");
    assert.equal(first.items.some((look) => look.id === malformedId), false);

    const seen = [];
    let cursor = null;
    for (let guard = 0; guard < 100; guard += 1) {
      const url = cursor
        ? `${base}/api/v1/looks?limit=2&cursor=${encodeURIComponent(cursor)}`
        : `${base}/api/v1/looks?limit=2`;
      const pageResponse = await fetch(url);
      assert.equal(pageResponse.status, 200);
      const page = await pageResponse.json();
      assert.ok(page.items.length <= 2);
      for (const look of page.items) {
        assert.equal(seen.includes(look.id), false);
        assert.notEqual(look.id, malformedId);
        seen.push(look.id);
      }
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    assert.deepEqual(seen, legacy.map((look) => look.id));

    const bad = await fetch(`${base}/api/v1/looks?cursor=${encodeURIComponent("@@@")}`);
    assert.equal(bad.status, 400);
    assert.deepEqual(await bad.json(), { error: "Bad request" });

    const wrongType = Buffer.from(JSON.stringify({ createdAt: "10", id: "look-1" }), "utf8").toString("base64url");
    const typed = await fetch(`${base}/api/v1/looks?limit=2&cursor=${encodeURIComponent(wrongType)}`);
    assert.equal(typed.status, 400);
    assert.deepEqual(await typed.json(), { error: "Bad request" });
  });

  it("keeps tied created_at rows in the same order in the legacy array and the pages", async () => {
    const stamp = randomBytes(4).toString("hex");
    const createdAt = 9_500_000_000_000;
    const tieIds = ["c", "b", "a"].map((suffix) => `api-tie-${stamp}-${suffix}`);
    for (const id of ["c", "a", "b"].map((suffix) => `api-tie-${stamp}-${suffix}`)) {
      await insertLook(id, { published: true, createdAt });
    }

    const legacyResponse = await fetch(`${base}/api/v1/looks`);
    assert.equal(legacyResponse.status, 200);
    const legacy = await legacyResponse.json();
    assert.ok(Array.isArray(legacy));
    const legacyIds = legacy.map((look) => look.id);
    assert.deepEqual(legacyIds.slice(0, 3), tieIds);

    const firstResponse = await fetch(`${base}/api/v1/looks?limit=2`);
    assert.equal(firstResponse.status, 200);
    const first = await firstResponse.json();
    assert.deepEqual(
      first.items.map((look) => look.id),
      tieIds.slice(0, 2),
    );

    const seen = [];
    let cursor = null;
    for (let guard = 0; guard < 100; guard += 1) {
      const url = cursor
        ? `${base}/api/v1/looks?limit=2&cursor=${encodeURIComponent(cursor)}`
        : `${base}/api/v1/looks?limit=2`;
      const pageResponse = await fetch(url);
      assert.equal(pageResponse.status, 200);
      const page = await pageResponse.json();
      assert.ok(page.items.length <= 2);
      for (const look of page.items) seen.push(look.id);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    assert.deepEqual(seen, legacyIds);
  });
});
