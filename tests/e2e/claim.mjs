#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createServer as createVite } from "vite";
import { chromium } from "playwright";

process.env.DB_PROVIDER = "pglite";
process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
process.env.MIGRATE_LOOK_PHOTOS = "0";
process.env.VITE_AUTH_ENABLED = "true";
process.env.EMAIL_PROVIDER = "console";
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("hex");

const screenshotDir = process.env.SHOT_DIR || "";
const stamp = randomBytes(4).toString("hex");
const email = `claim-e2e-${stamp}@example.com`;
const password = "looktag-claim-e2e-password";
const vite = await createVite({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let browser;

try {
  const database = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await database.getSql();
  const { createClaim } = await vite.ssrLoadModule("/src/server/services/claims-admin.ts");
  const claim = await createClaim(sql, {
    photo: new Uint8Array([1, 2, 3]),
    title: "A coat for you",
    caption: "Ready when you are.",
    pieces: [{ x: 0.45, y: 0.4, name: "Wool coat", url: "https://www.zalando.de/coat" }],
    handle: `claimcreator${stamp}`,
    email,
    sourceUrl: "https://social.example/claim-e2e",
  }, {
    storePhoto: async () => ({ imageSrc: "/looks/sunday-coat.webp", variantsJson: "" }),
  });
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  process.env.BETTER_AUTH_URL = base;
  if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB" });
  const page = await context.newPage();
  await page.goto(`${base}/preview/${claim.token}`, { waitUntil: "domcontentloaded" });
  await page.getByText("Nothing is live yet").waitFor();
  await page.locator(".consent-btn-ghost").first().click().catch(() => undefined);
  const consentToast = page.getByText("Got it. Analytics stays off.");
  await consentToast.waitFor({ state: "visible", timeout: 5000 }).catch(() => undefined);
  await consentToast.waitFor({ state: "detached" });
  assert.equal(await page.getByRole("heading", { name: "A coat for you" }).count(), 1);

  for (const viewport of [
    { name: "desktop", width: 1280, height: 800 },
    { name: "phone", width: 390, height: 844 },
    { name: "tablet", width: 834, height: 1112 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.waitForTimeout(150);
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `creator-claim-${viewport.name}.png`) });
  }

  const signup = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ name: "Claim Creator", email, password, username: `claimuser${stamp}` }),
  });
  const signupText = await signup.text();
  assert.equal(signup.ok, true, signupText);
  const sessionToken = signup.headers.get("set-auth-token");
  assert.ok(sessionToken, "sign-up should return the session token");

  await context.addInitScript((token) => {
    sessionStorage.setItem("grok-auth.bearer-token", token);
  }, sessionToken);
  await page.goto(`${base}/preview/${claim.token}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Claim this look" }).waitFor();
  let code = "";
  const originalInfo = console.info;
  console.info = (...args) => {
    if (args[0] === "[email]" && typeof args[1]?.text === "string") {
      code = args[1].text.match(/\b(\d{6})\b/)?.[1] ?? code;
      if (code) return;
    }
    originalInfo(...args);
  };
  try {
    await page.getByRole("button", { name: "Claim this look" }).click();
    await page.locator("#claim-code").waitFor();
  } finally {
    console.info = originalInfo;
  }
  assert.match(code, /^\d{6}$/);
  await page.locator("#claim-code").fill(code);
  await page.getByRole("button", { name: "Verify code" }).click();
  await page.waitForURL(/\/looks\/.+\/edit$/);
  await page.getByText("Save changes").waitFor();
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  console.log("ok - creator claims a private look with the email code");
} finally {
  await browser?.close();
  await vite.close();
}
