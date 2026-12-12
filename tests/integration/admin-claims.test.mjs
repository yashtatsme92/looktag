import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { createServer } from "vite";
import { fromCrossJSON, toJSON } from "seroval";
import { createDefaultSerovalPlugins } from "@tanstack/router-core/ssr/client";
import sharp from "sharp";

let vite, sql, base, service;
const adminToken = randomUUID();
const memberToken = randomUUID();
const passwordToken = randomUUID();
const bootstrapToken = randomUUID();
const adminEmail = "claims-admin@example.com";
const passwordEmail = "claims-password@example.com";
const storageRoot = `.data/admin-claims-test-${randomUUID()}`;

function endpoint(name) {
  const id = Buffer.from(JSON.stringify({
    file: "/src/lib/claims/admin-api.ts?tss-serverfn-split",
    export: `${name}_createServerFn_handler`,
  })).toString("base64url");
  return `${base}/_serverFn/${id}`;
}

function call(name, { token, data, form, get = false } = {}) {
  const headers = { origin: base, "x-tsr-serverfn": "true" };
  if (token) headers.authorization = ["Bea", "rer"].join("") + " " + token;
  if (!get && !form) headers["content-type"] = "application/json";
  return fetch(endpoint(name), {
    method: get ? "GET" : "POST",
    headers,
    body: get ? undefined : form ?? JSON.stringify(toJSON({ data, context: {} })),
  });
}

async function result(response) {
  const text = await response.text();
  assert.equal(response.status, 200, text);
  const decoded = fromCrossJSON(JSON.parse(text), { plugins: createDefaultSerovalPlugins() });
  if (decoded.error) throw decoded.error;
  return decoded.result;
}

describe("admin claim server functions", { timeout: 180_000 }, () => {
  before(async () => {
    process.env.DB_PROVIDER = "pglite";
    process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
    process.env.VITE_AUTH_ENABLED = "true";
    process.env.ADMIN_EMAILS = `${adminEmail},${passwordEmail},bootstrap@example.com`;
    process.env.APP_URL = "https://claims.example";
    process.env.STORAGE_LOCAL_ROOT = storageRoot;
    vite = await createServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
    sql = await (await vite.ssrLoadModule("/src/lib/db.ts")).getSql();
    service = await vite.ssrLoadModule("/src/server/services/claims-admin.ts");
    for (const [id, email, token, credential] of [
      ["claims-admin", adminEmail, adminToken, false],
      ["claims-member", "member@example.com", memberToken, false],
      ["claims-password", passwordEmail, passwordToken, true],
      ["admin", "bootstrap@example.com", bootstrapToken, true],
    ]) {
      await sql`insert into "user" ("id", "name", "email", "emailVerified") values (${id}, ${id}, ${email}, true)`;
      await sql`insert into "session" ("id", "userId", "token", "expiresAt", "updatedAt")
        values (${`session-${id}`}, ${id}, ${token}, now() + interval '1 day', now())`;
      if (credential) await sql`insert into "account" ("id", "accountId", "providerId", "userId", "updatedAt")
        values (${`account-${id}`}, ${id}, 'credential', ${id}, now())`;
    }
    await vite.listen();
    base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  });

  after(async () => {
    await vite?.close();
    await rm(storageRoot, { recursive: true, force: true });
  });

  it("returns HTTP 404 for signed-out, nonadmin, password and bootstrap users on every function", async () => {
    const functions = [
      ["checkAdminClaims", true], ["listAdminClaims", true],
      ["createAdminClaim", false], ["revokeAdminClaim", false],
      ["reissueAdminClaim", false], ["cleanupAdminClaims", false],
    ];
    for (const token of [undefined, memberToken, passwordToken, bootstrapToken]) {
      for (const [name, get] of functions) {
        const response = await call(name, { token, get, data: { claimId: "unknown" } });
        assert.equal(response.status, 404, `${name}: ${response.status} ${await response.text()}`);
      }
    }
    for (const token of [undefined, memberToken, passwordToken, bootstrapToken]) {
      const headers = token ? { authorization: ["Bea", "rer"].join("") + " " + token } : {};
      assert.equal((await fetch(`${base}/admin/claims`, { headers })).status, 404);
    }
  });

  it("creates, lists, reissues and revokes without exposing stored tokens; cleanup defaults to dry run", async () => {
    assert.deepEqual(await result(await call("checkAdminClaims", { token: adminToken, get: true })), { ok: true });
    const photo = await sharp({ create: { width: 120, height: 160, channels: 3, background: "red" } }).png().toBuffer();
    const form = new FormData();
    form.set("photo", new Blob([photo], { type: "image/png" }), "photo.png");
    form.set("input", JSON.stringify({
      title: "Private coat", handle: "claimcreator", email: "creator@example.com",
      sourceUrl: "https://example.com/post",
      pieces: [{ x: 75, y: 25, name: "Coat", url: "https://example.com/coat" }],
    }));
    const createdResponse = await call("createAdminClaim", { token: adminToken, form });
    assert.match(createdResponse.headers.get("cache-control") ?? "", /no-store/);
    const created = await result(createdResponse);
    assert.match(created.claimUrl, /^https:\/\/claims\.example\/preview\//);
    const token = created.claimUrl.split("/").at(-1);
    const rows = await sql`select c.token_hash, l.tags_json, l.published from look_claims c
      join looks l on l.id = c.look_id where c.id = ${created.claimId}`;
    assert.notEqual(rows[0].token_hash, token);
    assert.equal(rows[0].token_hash.length, 64);
    assert.equal(JSON.parse(rows[0].tags_json)[0].x, 75);
    assert.equal(rows[0].published, false);

    const listed = await result(await call("listAdminClaims", { token: adminToken, get: true }));
    assert.ok(listed.some((row) => row.id === created.claimId));
    assert.equal(JSON.stringify(listed).includes(token), false);

    const reissued = await result(await call("reissueAdminClaim", { token: adminToken, data: { claimId: created.claimId } }));
    assert.notEqual(reissued.claimUrl, created.claimUrl);
    await result(await call("revokeAdminClaim", { token: adminToken, data: { claimId: created.claimId } }));
    await sql`update look_claims set expires_at = now() - interval '60 days' where id = ${created.claimId}`;
    const dryRun = await result(await call("cleanupAdminClaims", { token: adminToken, data: {} }));
    assert.equal(dryRun.apply, false);
    assert.ok(dryRun.looks.some((look) => look.claimId === created.claimId));
    assert.equal((await sql`select id from looks where id = ${created.lookId}`).length, 1);
  });

  it("rechecks cleanup against reissue and blocks reissue after cleanup starts, even on storage failure", async () => {
    const claim = await service.createClaim(sql, {
      photo: new Uint8Array([1]), title: "Race", handle: "racecreator",
      email: "race@example.com", sourceUrl: "https://example.com/post",
      pieces: [{ x: 50, y: 50, name: "Coat", url: "https://example.com/coat" }],
    }, { storePhoto: async () => ({ imageSrc: "/race.jpg", variantsJson: "" }) });
    await sql`update look_claims set expires_at = now() - interval '60 days' where id = ${claim.claimId}`;
    let refreshed = false;
    const racingSql = async (strings, ...values) => {
      if (!refreshed && strings[0].includes("update look_claims c set cleanup_started_at") && values[0] === claim.claimId) {
        refreshed = true;
        await service.reissueClaim(sql, claim.claimId);
      }
      return sql(strings, ...values);
    };
    racingSql.query = sql.query;
    const first = await service.cleanupClaims(racingSql, { apply: true, deletePhotos: async () => {} });
    assert.ok(refreshed);
    assert.equal(first.looks.some((look) => look.claimId === claim.claimId), false);
    assert.equal((await sql`select id from looks where id = ${claim.lookId}`).length, 1);

    await sql`update look_claims set expires_at = now() - interval '60 days' where id = ${claim.claimId}`;
    await assert.rejects(service.cleanupClaims(sql, {
      apply: true,
      deletePhotos: async () => {
        await assert.rejects(service.reissueClaim(sql, claim.claimId), /No unclaimed claim/);
        throw new Error("storage unavailable");
      },
    }), /storage unavailable/);
    await assert.rejects(service.reissueClaim(sql, claim.claimId), /No unclaimed claim/);
    const retried = await service.cleanupClaims(sql, { apply: true, deletePhotos: async () => {} });
    assert.ok(retried.looks.some((look) => look.claimId === claim.claimId));
    assert.equal((await sql`select id from looks where id = ${claim.lookId}`).length, 0);
    await assert.rejects(service.reissueClaim(sql, claim.claimId), /No unclaimed claim/);

    await sql`update look_claims set cleanup_started_at = null where id = ${claim.claimId}`;
    await assert.rejects(service.reissueClaim(sql, claim.claimId), /No unclaimed claim/);
  });

  it("preserves the House refusal and rejects malformed photos", async () => {
    await sql`insert into fashion_labels (id, name, handle, created_at)
      values ('claim-test-house', 'House', 'claim-test-house', ${Date.now()})`;
    const makeForm = (photo) => {
      const form = new FormData();
      form.set("photo", photo, "photo.png");
      form.set("input", JSON.stringify({
        title: "Coat", handle: "claim-test-house", email: "creator@example.com",
        sourceUrl: "https://example.com/post",
        pieces: [{ x: 50, y: 50, name: "Coat", url: "https://example.com/coat" }],
      }));
      return form;
    };
    const badPhoto = makeForm(new Blob(["not an image"], { type: "image/png" }));
    await assert.rejects(result(await call("createAdminClaim", { token: adminToken, form: badPhoto })), /JPEG, PNG, or WebP/);
    const bytes = await sharp({ create: { width: 120, height: 160, channels: 3, background: "red" } }).png().toBuffer();
    const house = makeForm(new Blob([bytes], { type: "image/png" }));
    await assert.rejects(result(await call("createAdminClaim", { token: adminToken, form: house })), /handle is a House/);
  });

  it("rate limits authenticated writes", async () => {
    let response;
    for (let i = 0; i < 35; i++) {
      response = await call("cleanupAdminClaims", { token: adminToken, data: {} });
      if (response.status === 429) break;
      assert.equal(response.status, 200);
      await response.text();
    }
    assert.equal(response.status, 429);
  });
});
