#!/usr/bin/env node
/**
 * Username required at sign-up (owner decision 2026-12-07), in the browser.
 *   BASE_URL=http://127.0.0.1:8080 node tests/e2e/username-signup.mjs
 * SHOT_DIR=docs/pr-previews/username-signup → also save screenshots.
 *
 * - Email sign-up form has a Username field: empty, invalid, reserved and taken
 *   are refused beside the field; a free one creates the account with it.
 * - A brand-new non-email account (signed gate identity, the same Better Auth
 *   OAuth user path as Google / Apple / X) is sent to the one-time
 *   pick-a-username step before the app, and only once.
 * - Existing accounts with a username, and the admin account without one, are
 *   never sent to the step.
 *
 * The gate identity is verified against a local JWKS on 127.0.0.1:6014, the
 * preview gate origin the dev server uses when GROK_GATE_ORIGIN is unset.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { chromium } from "playwright";
import { BOOT_SKIP_KEY, resolveAdminCredentials } from "./helpers.mjs";

const BASE = (process.env.BASE_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const GATE_ORIGIN = (process.env.GROK_GATE_ORIGIN || "http://127.0.0.1:6014").replace(/\/$/, "");
const SHOT_DIR = process.env.SHOT_DIR || "";
const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
];
const stamp = Date.now().toString(36);
const PASSWORD = "looktag-e2e-pass-1";
if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });

const keys = await generateKeyPair("EdDSA", { crv: "Ed25519" });
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "e2e" };
const gatePort = Number(new URL(GATE_ORIGIN).port || 80);
const gate = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ keys: [jwk] }));
});
await new Promise((resolve) => gate.listen(gatePort, "127.0.0.1", resolve));

async function gateToken(sub) {
  return new SignJWT({ email: `${sub}@example.com`, name: "Jonas Brandt" })
    .setProtectedHeader({ alg: "EdDSA", kid: "e2e" })
    .setSubject(sub)
    .setIssuer(GATE_ORIGIN)
    .setAudience("preview")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(keys.privateKey);
}

async function newContext(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: "en-GB" });
  await context.addInitScript((boot) => {
    try {
      sessionStorage.setItem(boot, "done");
    } catch {
      /* ignore */
    }
  }, BOOT_SKIP_KEY);
  return context;
}

async function dismissConsent(page) {
  const reject = page.locator(".consent-btn-ghost").first();
  if (await reject.isVisible().catch(() => false)) {
    await reject.click().catch(() => {});
    // Let the "Analytics stays off" toast clear before a screenshot.
    await page.waitForTimeout(4_500);
  }
}

async function shot(page, name) {
  if (!SHOT_DIR) return;
  await dismissConsent(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOT_DIR, `${name}.png`) });
}

async function openSignup(page) {
  await page.goto(`${BASE}/login?next=%2Fcreate`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator("form[data-hydrated='true']").waitFor({ timeout: 20_000 });
  const tab = page.getByRole("button", { name: "Create account", exact: true });
  if (await tab.count()) await tab.first().click();
  await page.locator("#creator-handle").waitFor({ timeout: 8_000 });
}

async function fillRest(page, email) {
  await page.locator("#creator-name").fill("Nadia Okafor");
  await page.locator("#creator-city").fill("Berlin");
  await page.locator("#creator-email").fill(email);
  await page.locator("#creator-password").fill(PASSWORD);
}

const submit = (page) => page.locator("form").getByRole("button", { name: "Create account" }).click();

async function fieldError(page, pattern) {
  await page.getByText(pattern).first().waitFor({ timeout: 8_000 });
}

const browser = await chromium.launch({ headless: true });
let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`ok - ${label}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok - ${label}\n  ${error instanceof Error ? error.stack : error}`);
  }
};

try {
  const taken = `taken${stamp}`;
  for (const vp of VIEWPORTS) {
    const context = await newContext(browser, vp);
    const page = await context.newPage();
    try {
      await check(`${vp.name}: email sign-up refuses empty, invalid, reserved and taken usernames`, async () => {
        await openSignup(page);
        await fillRest(page, `refused-${vp.name}-${stamp}@looktag.test`);
        await submit(page);
        await fieldError(page, /Pick a username\./);
        await page.locator("#creator-handle").fill("a--b");
        await submit(page);
        await fieldError(page, /Can't use that one/);
        await page.locator("#creator-handle").fill("looks");
        await submit(page);
        await fieldError(page, /Can't use that one/);
        if (vp.name === "desktop") {
          // Claim a name through the API, then try it from the form.
          const res = await page.request.post(`${BASE}/api/auth/sign-up/email`, {
            headers: { origin: BASE },
            data: { email: `${taken}@looktag.test`, password: PASSWORD, name: "Taken", username: taken },
          });
          assert.equal(res.status(), 200);
          await page.context().clearCookies();
        }
        await page.locator("#creator-handle").fill(taken.toUpperCase());
        await fieldError(page, /That one's taken/);
        const refused = page.waitForResponse((res) => res.url().includes("/api/auth/sign-up/email"), { timeout: 15_000 });
        await submit(page);
        assert.equal((await refused).status(), 409);
        await fieldError(page, /That one's taken/);
        assert.match(page.url(), /\/login/);
      });

      await check(`${vp.name}: email sign-up with a free username creates the account`, async () => {
        const username = `nadia${vp.name.slice(0, 1)}${stamp}`;
        await page.locator("#creator-handle").fill(username);
        await page.getByText("Available").first().waitFor({ timeout: 8_000 });
        await page.locator("#creator-email").fill(`nadia-${vp.name}-${stamp}@looktag.test`);
        await shot(page, `signup-username-${vp.width}x${vp.height}`);
        await submit(page);
        await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
        const me = await page.evaluate(async () => (await fetch("/api/v1/me", { credentials: "same-origin" })).json());
        assert.equal(me.username, username);
        assert.equal(me.needsUsername, false);
        // Existing user with a username: never sent to the step.
        await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(1_500);
        assert.doesNotMatch(new URL(page.url()).pathname, /^\/welcome/);
      });
    } finally {
      await context.close();
    }

    const oauth = await newContext(browser, vp);
    const fresh = await oauth.newPage();
    const token = await gateToken(`e2e-${vp.name}-${stamp}`);
    await fresh.route("**/api/auth/get-session**", (route) =>
      route.continue({ headers: { ...route.request().headers(), "x-grok-identity": token } }),
    );
    try {
      await check(`${vp.name}: a brand-new OAuth account picks a username before the app, once`, async () => {
        await fresh.goto(`${BASE}/create`, { waitUntil: "domcontentloaded", timeout: 30_000 });
        await fresh.waitForURL(/\/welcome\?next=%2Fcreate/, { timeout: 20_000 });
        await fresh.locator("#onboarding-username").waitFor({ timeout: 10_000 });
        const me = await fresh.evaluate(async () => (await fetch("/api/v1/me", { credentials: "same-origin" })).json());
        assert.equal(me.needsUsername, true);
        assert.equal(me.username, null, "no auto-assigned handle");
        // No app navigation on the gate step (desktop nav and phone tab bar are hidden).
        assert.equal(await fresh.locator(".web-nav").count(), 0, "no desktop nav on /welcome");
        assert.equal(await fresh.locator(".web-header a").count(), 0, "no header links on /welcome");
        // Leaving the step is not possible until a username is picked.
        await fresh.goto(`${BASE}/houses`, { waitUntil: "domcontentloaded" });
        await fresh.waitForURL(/\/welcome/, { timeout: 15_000 });
        await fresh.locator("#onboarding-username").fill("looks");
        await fresh.getByRole("button", { name: "Continue" }).click();
        await fieldError(fresh, /Can't use that one/);
        await fresh.locator("#onboarding-username").fill(taken);
        await fresh.getByRole("button", { name: "Continue" }).click();
        await fieldError(fresh, /That one's taken/);
        const username = `jonas${vp.name.slice(0, 1)}${stamp}`;
        await fresh.locator("#onboarding-username").fill(username);
        await fresh.getByText("Available").first().waitFor({ timeout: 8_000 });
        await shot(fresh, `onboarding-username-${vp.width}x${vp.height}`);
        await fresh.getByRole("button", { name: "Continue" }).click();
        await fresh.waitForURL((url) => url.pathname === "/houses", { timeout: 20_000 });
        const after = await fresh.evaluate(async () => (await fetch("/api/v1/me", { credentials: "same-origin" })).json());
        assert.equal(after.username, username);
        await fresh.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await fresh.waitForTimeout(1_500);
        assert.doesNotMatch(new URL(fresh.url()).pathname, /^\/welcome/);
      });
    } finally {
      await oauth.close();
    }
  }

  const adminContext = await newContext(browser, VIEWPORTS[0]);
  const admin = await adminContext.newPage();
  try {
    await check("existing account without a username is never sent to the step", async () => {
      const { email, password } = resolveAdminCredentials();
      const res = await admin.request.post(`${BASE}/api/auth/sign-in/email`, {
        headers: { origin: BASE },
        data: { email, password },
      });
      assert.equal(res.status(), 200);
      await admin.goto(`${BASE}/create`, { waitUntil: "domcontentloaded" });
      await admin.waitForTimeout(2_000);
      assert.doesNotMatch(new URL(admin.url()).pathname, /^\/welcome/);
      const prompt = await admin.evaluate(async () => (await fetch("/api/v1/me", { credentials: "same-origin" })).json());
      assert.equal(prompt.needsUsername, false);
    });
  } finally {
    await adminContext.close();
  }
} finally {
  await browser.close();
  gate.close();
}

if (failures) {
  console.error(`${failures} username sign-up check(s) failed`);
  process.exit(1);
}
console.log("username sign-up e2e passed");
