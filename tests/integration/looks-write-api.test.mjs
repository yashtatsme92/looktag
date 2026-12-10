/**
 * Create, upload, and delete looks over /api/v1.
 *
 *   node --test tests/integration/looks-write-api.test.mjs
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const BEARER = ["Bea", "rer"].join("");
const PASSWORD = "correct-horse-battery-1";

let server;
let base;
let photo;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("dev server exited early");
    try {
      const res = await fetch(`${url}/api/auth/ok`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("dev server did not start");
}

function call(path, { method = "GET", headers = {}, body } = {}) {
  return fetch(`${base}${path}`, {
    method,
    redirect: "manual",
    headers: {
      origin: base,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const bearerHeader = (token) => ({ authorization: `${BEARER} ${token}` });

async function signUp(email) {
  const res = await call("/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password: PASSWORD, name: "API Writer", username: `u${Math.random().toString(36).slice(2, 12)}` },
  });
  assert.equal(res.status, 200, await res.clone().text());
  const token = res.headers.get("set-auth-token");
  assert.ok(token);
  return token;
}

describe("look write HTTP API", { timeout: 180_000 }, () => {
  before(async () => {
    const jpeg = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 80, g: 40, b: 20 } },
    })
      .jpeg()
      .toBuffer();
    photo = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port)], {
      stdio: "ignore",
      detached: true,
      env: {
        ...process.env,
        VITE_AUTH_ENABLED: "true",
        BETTER_AUTH_URL: base,
        BETTER_AUTH_SECRET: randomBytes(24).toString("hex"),
        LOOKTAG_ALLOW_EPHEMERAL_DB: "1",
      },
    });
    await waitForServer(base, server);
  });

  after(() => {
    if (server?.pid) {
      try {
        process.kill(-server.pid, "SIGTERM");
      } catch {
        // already gone
      }
    }
  });

  it("returns 401 when signed out", async () => {
    const create = await call("/api/v1/looks", { method: "POST", body: { title: "Nope", imageSrc: "/looks/sunday-coat.webp" } });
    assert.equal(create.status, 401);
    assert.equal(create.headers.get("cache-control"), "no-store");
    assert.deepEqual(await create.json(), { error: "Unauthorized" });

    const upload = await call("/api/v1/looks/look-missing/image", { method: "POST", body: { imageSrc: photo } });
    assert.equal(upload.status, 401);
    assert.equal(upload.headers.get("cache-control"), "no-store");

    const remove = await call("/api/v1/looks/look-missing", { method: "DELETE" });
    assert.equal(remove.status, 401);
    assert.equal(remove.headers.get("cache-control"), "no-store");
  });

  it("rejects bad input with 400", async () => {
    const token = await signUp(`bad-${randomBytes(4).toString("hex")}@example.com`);
    const missing = await call("/api/v1/looks", {
      method: "POST",
      headers: bearerHeader(token),
      body: { title: "Coat" },
    });
    assert.equal(missing.status, 400);
    assert.deepEqual(await missing.json(), { error: "Bad request" });

    const blank = await call("/api/v1/looks", {
      method: "POST",
      headers: bearerHeader(token),
      body: { title: "   ", imageSrc: "/looks/sunday-coat.webp" },
    });
    assert.equal(blank.status, 400);

    const created = await call("/api/v1/looks", {
      method: "POST",
      headers: bearerHeader(token),
      body: { title: "Good Coat", imageSrc: "/looks/sunday-coat.webp" },
    });
    assert.equal(created.status, 200, await created.clone().text());
    const look = await created.json();

    const upload = await call(`/api/v1/looks/${look.id}/image`, {
      method: "POST",
      headers: bearerHeader(token),
      body: { imageSrc: "not-a-photo" },
    });
    assert.equal(upload.status, 400);
    assert.equal(upload.headers.get("cache-control"), "no-store");

    const remove = await call("/api/v1/looks/bad!id", { method: "DELETE", headers: bearerHeader(token) });
    assert.equal(remove.status, 400);
  });

  it("lets the owner create, upload, and delete, and blocks another user", async () => {
    const owner = await signUp(`owner-${randomBytes(4).toString("hex")}@example.com`);
    const other = await signUp(`other-${randomBytes(4).toString("hex")}@example.com`);
    const me = await call("/api/v1/me", { headers: bearerHeader(owner) });
    const userId = (await me.json()).user.id;

    const created = await call("/api/v1/looks", {
      method: "POST",
      headers: bearerHeader(owner),
      body: { title: "Owner Coat", caption: "Wool", imageSrc: "/looks/sunday-coat.webp" },
    });
    assert.equal(created.status, 200);
    assert.equal(created.headers.get("cache-control"), "no-store");
    const look = await created.json();
    assert.equal(look.title, "Owner Coat");
    assert.equal(look.userId, userId);
    assert.equal(look.caption, "Wool");

    const forbidden = await call(`/api/v1/looks/${look.id}`, { method: "DELETE", headers: bearerHeader(other) });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.headers.get("cache-control"), "no-store");
    assert.deepEqual(await forbidden.json(), { error: "You can only delete your own looks." });

    const uploaded = await call(`/api/v1/looks/${look.id}/image`, {
      method: "POST",
      headers: bearerHeader(owner),
      body: { imageSrc: photo },
    });
    assert.equal(uploaded.status, 200, await uploaded.clone().text());
    const next = await uploaded.json();
    assert.equal(next.id, look.id);
    assert.equal(next.imageSrc.startsWith("data:"), false);
    assert.notEqual(next.imageSrc, look.imageSrc);

    const removed = await call(`/api/v1/looks/${look.id}`, { method: "DELETE", headers: bearerHeader(owner) });
    assert.equal(removed.status, 200);
    assert.deepEqual(await removed.json(), { id: look.id });

    const gone = await call(`/api/v1/looks/${look.id}`);
    assert.equal(gone.status, 404);
  });
});
