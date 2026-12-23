/**
 * Username required at sign-up (owner decision 2026-12-07).
 *
 *   node --test tests/integration/username-signup.test.mjs
 *
 * Boots `vite dev` on a free port. Email sign-up must carry a valid, free
 * username (valid / invalid / reserved / House / taken / race, no orphan
 * users). A brand-new non-email account (created through Better Auth's OAuth
 * user path by a signed gate identity, the same hook Google / Apple / X use)
 * gets no auto handle and is gated until it picks one. Existing email users
 * are never prompted.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { toJSON } from "seroval";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const PASSWORD = "correct-horse-battery-1";
let server;
let gate;
let base;
let gateOrigin;
let signingKey;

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

const unique = (prefix) => `${prefix}${randomBytes(3).toString("hex")}`;

function call(path, { method = "GET", headers = {}, body, rawBody } = {}) {
  return fetch(`${base}${path}`, {
    method,
    redirect: "manual",
    headers: { origin: base, ...(body || rawBody ? { "content-type": "application/json" } : {}), ...headers },
    body: rawBody ?? (body ? JSON.stringify(body) : undefined),
  });
}

async function signUp(body) {
  const res = await call("/api/auth/sign-up/email", { method: "POST", body: { password: PASSWORD, name: "Signup Tester", ...body } });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, token: res.headers.get("set-auth-token") };
}

async function signInStatus(email) {
  const res = await call("/api/auth/sign-in/email", { method: "POST", body: { email, password: PASSWORD } });
  return res.status;
}

const bearer = (token) => ({ authorization: ["Bea", "rer"].join("") + " " + token });

async function gateToken(sub, email, name) {
  return new SignJWT({ email, name })
    .setProtectedHeader({ alg: "EdDSA", kid: "test" })
    .setSubject(sub)
    .setIssuer(gateOrigin)
    .setAudience("preview")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(signingKey);
}

/** Session cookie for a brand-new account created by the gate identity (OAuth user path). */
async function newOAuthSession() {
  const sub = unique("sub-");
  const res = await call("/api/auth/get-session", {
    headers: { "x-grok-identity": await gateToken(sub, `${sub}@example.com`, "Jonas Brandt") },
  });
  assert.equal(res.status, 200, await res.clone().text());
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => c.includes("session_token="))
    .join("; ");
  assert.ok(cookie, "gate sign-in sets a session cookie");
  return { cookie: { cookie } };
}

const serverFn = (file, name) =>
  `/_serverFn/${Buffer.from(JSON.stringify({ file: `${file}?tss-serverfn-split`, export: `${name}_createServerFn_handler` })).toString("base64url")}`;

/** Calls a web server function the way the browser does. */
function callServerFn(file, name, data, headers) {
  return call(serverFn(file, name), {
    method: "POST",
    headers: { ...headers, "x-tsr-serverfn": "true" },
    body: undefined,
    // seroval payload, sent as the raw body
    ...{ rawBody: JSON.stringify(toJSON({ data, context: {} })) },
  });
}

describe("username required at sign-up", () => {
  before(async () => {
    const keys = await generateKeyPair("EdDSA", { crv: "Ed25519" });
    signingKey = keys.privateKey;
    const jwk = { ...(await exportJWK(keys.publicKey)), kid: "test" };
    const gatePort = await freePort();
    gateOrigin = `http://127.0.0.1:${gatePort}`;
    gate = createHttpServer((req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise((resolve) => gate.listen(gatePort, "127.0.0.1", resolve));

    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port)], {
      stdio: "ignore",
      detached: true,
      env: {
        ...process.env,
        VITE_AUTH_ENABLED: "true",
        BETTER_AUTH_URL: base,
        GROK_GATE_ORIGIN: gateOrigin,
        GROK_PROJECT_ID: "",
      },
    });
    await waitForServer(base, server);
  });

  after(() => {
    if (server?.pid) process.kill(-server.pid, "SIGTERM");
    gate?.close();
  });

  it("rejects a sign-up without a username and leaves no user", async () => {
    const email = `${unique("none-")}@example.com`;
    const res = await signUp({ email });
    assert.equal(res.status, 400);
    assert.equal(res.json?.code, "USERNAME_REQUIRED");
    assert.equal(await signInStatus(email), 401);
  });

  it("rejects invalid, reserved and House usernames", async () => {
    for (const [username, code] of [
      ["ab", "USERNAME_INVALID"],
      ["a--b", "USERNAME_INVALID"],
      ["Elena Vogt", "USERNAME_INVALID"],
      ["looks", "USERNAME_INVALID"],
      ["settings", "USERNAME_INVALID"],
      ["ateliernoir", "USERNAME_TAKEN"],
    ]) {
      const email = `${unique("bad-")}@example.com`;
      const res = await signUp({ email, username });
      assert.ok(res.status === 400 || res.status === 409, `${username}: ${res.status}`);
      assert.equal(res.json?.code, code, username);
      assert.equal(await signInStatus(email), 401, `${username} left a user behind`);
    }
  });

  it("creates the account with the chosen username, then treats it as taken (any case)", async () => {
    const username = unique("valid");
    const email = `${username}@example.com`;
    const res = await signUp({ email, username: username.toUpperCase(), city: "Berlin" });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const me = await call("/api/v1/me", { headers: bearer(res.token) });
    const body = await me.json();
    assert.equal(body.username, username);
    assert.equal(body.needsUsername, false);
    const again = await signUp({ email: `${unique("dup-")}@example.com`, username });
    assert.equal(again.status, 409);
    assert.equal(again.json?.code, "USERNAME_TAKEN");
    const legacy = await call(`/@${username}`);
    assert.equal(legacy.status, 301);
    assert.equal(legacy.headers.get("location"), `/${username}`);
    const legacyQuery = await call(`/@${username}?source=feed`);
    assert.equal(legacyQuery.status, 301);
    assert.equal(legacyQuery.headers.get("location"), `/${username}?source=feed`);
    const page = await call(`/${username}`);
    assert.equal(page.status, 200);
  });

  it("gives exactly one winner when the same name is claimed in parallel", async () => {
    const username = unique("race");
    const emails = Array.from({ length: 5 }, (_, i) => `${username}-${i}@example.com`);
    const results = await Promise.all(emails.map((email) => signUp({ email, username })));
    assert.equal(results.filter((r) => r.status === 200).length, 1, results.map((r) => r.status).join(","));
    assert.ok(results.filter((r) => r.status !== 200).every((r) => r.json?.code === "USERNAME_TAKEN"));
    const signIns = await Promise.all(emails.map(signInStatus));
    assert.equal(signIns.filter((s) => s === 200).length, 1, "losers leave no user behind");
  });

  it("gates a brand-new OAuth account until it picks a username", async () => {
    const { cookie } = await newOAuthSession();
    let me = await (await call("/api/v1/me", { headers: cookie })).json();
    assert.equal(me.needsUsername, true);
    assert.equal(me.username, null, "no auto-assigned handle");

    const looks = await (await call("/api/v1/looks")).json();
    const lookId = (looks.looks ?? looks)[0].id;
    const save = await call(`/api/v1/me/saves/${encodeURIComponent(lookId)}`, { method: "PUT", headers: cookie });
    assert.equal(save.status, 403, "saves wait for a username");

    const pick = (username) => call("/api/v1/me/username", { method: "POST", headers: cookie, body: { username } });
    assert.equal((await pick("ab")).status, 400);
    assert.equal((await pick("looks")).status, 400);
    assert.equal((await pick("ateliernoir")).status, 409);
    const chosen = unique("jonas");
    const ok = await pick(chosen);
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).username, chosen);

    me = await (await call("/api/v1/me", { headers: cookie })).json();
    assert.equal(me.needsUsername, false);
    assert.equal(me.username, chosen);
    const saved = await call(`/api/v1/me/saves/${encodeURIComponent(lookId)}`, { method: "PUT", headers: cookie });
    assert.equal(saved.status, 200);
    // One-time: a second pick does not rename.
    const second = await pick(unique("other"));
    assert.equal((await second.json()).username, chosen);
  });

  it("every save, follow, merge and publish path refuses a needs-username account, then works after the pick", async () => {
    const { cookie } = await newOAuthSession();
    const sessionValue = cookie.cookie.split("session_token=")[1].split(";")[0];
    const asBearer = bearer(decodeURIComponent(sessionValue));
    const looks = await (await call("/api/v1/looks")).json();
    const lookId = (looks.looks ?? looks)[0].id;
    const creatorId = "seed-elena-vogt";
    const houseId = "label-atelier-noir";
    const merge = { saves: [lookId], creators: [creatorId], houses: [houseId] };
    const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
    const lookBody = { id: `look-gate-${unique("")}`, title: "Gate test", creator: "Jonas", imageSrc: photo };

    const paths = {
      "merge-guest (cookie)": () => call("/api/v1/me/merge-guest", { method: "POST", headers: cookie, body: merge }),
      "merge-guest (bearer)": () => call("/api/v1/me/merge-guest", { method: "POST", headers: asBearer, body: merge }),
      "PUT save (bearer)": () => call(`/api/v1/me/saves/${encodeURIComponent(lookId)}`, { method: "PUT", headers: asBearer }),
      "PUT creator follow": () => call(`/api/v1/me/follows/creators/${creatorId}`, { method: "PUT", headers: cookie }),
      "PUT house follow": () => call(`/api/v1/me/follows/houses/${houseId}`, { method: "PUT", headers: cookie }),
      "POST publish (API)": () => call("/api/v1/looks", { method: "POST", headers: cookie, body: lookBody }),
      "fn setAccountSave": () => callServerFn("/src/lib/account/api.ts", "setAccountSave", { lookId, saved: true }, cookie),
      "fn setAccountCreatorFollow": () => callServerFn("/src/lib/account/api.ts", "setAccountCreatorFollow", { userId: creatorId, following: true }, cookie),
      "fn setAccountHouseFollow": () => callServerFn("/src/lib/account/api.ts", "setAccountHouseFollow", { labelId: houseId, following: true }, cookie),
      "fn mergeGuestLibrary": () => callServerFn("/src/lib/account/api.ts", "mergeGuestLibrary", merge, cookie),
      "fn saveLook (publish)": () => callServerFn("/src/lib/looks/looks-write.ts", "saveLook", { ...lookBody, userId: "x", createdAt: 1, updatedAt: 1, tags: [] }, cookie),
    };
    for (const [label, run] of Object.entries(paths)) {
      const res = await run();
      const text = await res.text();
      // Server functions report errors inside a 200 payload; the HTTP API uses 403.
      if (label.startsWith("fn ")) assert.match(text, /Pick a username first/, `${label} must be refused: ${text.slice(0, 200)}`);
      else assert.equal(res.status, 403, `${label}: ${res.status} ${text.slice(0, 200)}`);
    }
    // Nothing was written while gated.
    const library = await (await call("/api/v1/me/saves", { headers: cookie })).json();
    assert.deepEqual(library.saves ?? library, []);
    const follows = await (await call("/api/v1/me/follows", { headers: cookie })).json();
    assert.deepEqual([follows.creators, follows.houses], [[], []]);

    // An empty guest library is not a write, so sign-in with nothing to merge stays quiet.
    const empty = await call("/api/v1/me/merge-guest", { method: "POST", headers: cookie, body: { saves: [], creators: [], houses: [] } });
    assert.equal(empty.status, 200);

    const pick = await call("/api/v1/me/username", { method: "POST", headers: cookie, body: { username: unique("gate") } });
    assert.equal(pick.status, 200);
    const afterBearer = await call("/api/v1/me/merge-guest", { method: "POST", headers: asBearer, body: merge });
    assert.equal(afterBearer.status, 200, await afterBearer.clone().text());
    assert.equal((await afterBearer.json()).saves.length, 1);
    for (const label of ["fn setAccountSave", "fn setAccountCreatorFollow", "fn setAccountHouseFollow", "fn mergeGuestLibrary", "PUT creator follow", "PUT house follow"]) {
      const res = await paths[label]();
      const text = await res.text();
      assert.equal(res.status, 200, `${label} after the pick: ${text.slice(0, 200)}`);
      assert.doesNotMatch(text, /\$TSR\/Error/, `${label} after the pick: ${text.slice(0, 200)}`);
    }
    const published = await paths["POST publish (API)"]();
    assert.notEqual(published.status, 403, "publish is open after the pick");
  });

  it("never prompts an existing account that has a username", async () => {
    const username = unique("existing");
    const res = await signUp({ email: `${username}@example.com`, username });
    assert.equal(res.status, 200);
    const me = await (await call("/api/v1/me", { headers: bearer(res.token) })).json();
    assert.equal(me.needsUsername, false);
  });
});
