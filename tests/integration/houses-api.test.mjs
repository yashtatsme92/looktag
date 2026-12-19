import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer as createVite } from "vite";
import { randomBytes } from "node:crypto";

let vite;
let base;
let sql;

describe("public Houses HTTP API", { concurrency: 1 }, () => {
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

  it("lists approved Houses and returns their collections and looks", async () => {
    const suffix = randomBytes(8).toString("hex");
    const houseId = `api-house-${suffix}`;
    const collectionId = `api-collection-${suffix}`;
    const lookId = `api-house-look-${suffix}`;
    await sql.query(
      `insert into fashion_labels
        (id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, null, '', '')`,
      [houseId, "API Test House", `api-house-${suffix}`, "A test House.", "Paris", "[]", true, Date.now(), "approved"],
    );
    await sql.query(
      `insert into fashion_labels (id, name, handle, bio, city, moods_json, scouted, created_at, status)
       values ($1, $2, $3, '', '', '[]', false, $4, 'pending')`,
      [`api-pending-${suffix}`, "Pending House", `api-pending-${suffix}`, Date.now()],
    );
    await sql.query(
      `insert into fashion_collections
        (id, label_id, name, slug, caption, season, moods_json, sort_order, created_at)
       values ($1, $2, $3, $4, '', '', '[]', 0, $5)`,
      [collectionId, houseId, "Spring", "spring", Date.now()],
    );
    await sql.query(
      `insert into looks
        (id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
         pin_count, compared_count, retailer_count, published, created_at, updated_at, collection_id)
       values ($1, $2, $3, '', '', '/looks/sunday-coat.webp', '[]', '[]', 0, 0, 0, true, $4, $4, $5)`,
      [lookId, houseId, "House Look", Date.now(), collectionId],
    );

    const listed = await fetch(`${base}/api/v1/houses`);
    assert.equal(listed.status, 200);
    assert.equal(listed.headers.get("cache-control"), "no-store");
    const houses = await listed.json();
    assert.equal(houses.some((house) => house.id === houseId), true);
    assert.equal(houses.some((house) => house.id === `api-pending-${suffix}`), false);

    const detail = await fetch(`${base}/api/v1/houses/${houseId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.headers.get("cache-control"), "no-store");
    const house = await detail.json();
    assert.equal(house.label.id, houseId);
    assert.equal(house.collection[0].id, lookId);
    assert.equal(house.collections[0].collection.id, collectionId);
    assert.equal(house.collections[0].looks[0].id, lookId);

    const missing = await fetch(`${base}/api/v1/houses/missing-house-${suffix}`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: "Not found" });
  });
});
