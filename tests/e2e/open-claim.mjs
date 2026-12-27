#!/usr/bin/env node
// Open claim (no target email): the signed-in visitor enters their own email,
// gets the code there, verifies it and claims the look; the link then stops working.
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
const accountEmail = `open-account-${stamp}@example.com`;
const enteredEmail = `owner-${stamp}@example.com`;
const password = "looktag-open-claim-e2e-password";
const vite = await createVite({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let browser;

try {
  const database = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await database.getSql();
  const { createClaim } = await vite.ssrLoadModule("/src/server/services/claims-admin.ts");
  const claim = await createClaim(sql, {
    photo: new Uint8Array([1, 2, 3]),
    title: "A cardigan look for you",
    caption: "Ready when you are.",
    pieces: [{ x: 45, y: 40, name: "Mohair cardigan", url: "https://www.zalando.de/cardigan" }],
    handle: `opencreator${stamp}`,
    open: true,
    sourceUrl: "https://social.example/open-claim-e2e",
    credit: "Photo by @opencreator on Instagram",
  }, {
    storePhoto: async () => ({ imageSrc: "/looks/sunday-coat.webp", variantsJson: "" }),
  });
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  process.env.BETTER_AUTH_URL = base;
  if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });

  const signup = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ name: "Open Claimer", email: accountEmail, password, username: `openuser${stamp}` }),
  });
  const signupText = await signup.text();
  assert.equal(signup.ok, true, signupText);
  const sessionToken = signup.headers.get("set-auth-token");
  assert.ok(sessionToken, "sign-up should return the session token");

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB" });
  await context.addCookies([
    { name: "lt_consent", value: "granted", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  await context.addInitScript((token) => {
    sessionStorage.setItem("grok-auth.bearer-token", token);
  }, sessionToken);
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => requests.push({ url: request.url(), body: request.postData() || "" }));
  const response = await page.goto(`${base}/preview/${claim.token}`, { waitUntil: "domcontentloaded" });
  assert.match(response.headers()["cache-control"], /no-store/);
  assert.match(response.headers()["x-robots-tag"], /noindex/);
  assert.equal(response.headers()["referrer-policy"], "no-referrer");

  // Email-entry step, prefilled with the account email; the claimant can use another address.
  const emailInput = page.locator("#claim-email");
  await emailInput.waitFor();
  await page.waitForFunction((value) => document.querySelector("#claim-email")?.value === value, accountEmail, { timeout: 10000 });
  assert.equal(await page.getByRole("button", { name: "Claim this look" }).count(), 0);
  await emailInput.fill(enteredEmail);
  // Screenshots only once the boot splash has gone.
  await page.waitForSelector("html.boot-done", { state: "attached", timeout: 15000 });
  await page.waitForTimeout(800);
  for (const viewport of [
    { name: "desktop", width: 1280, height: 800 },
    { name: "phone", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await emailInput.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector("#claim-email")?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(200);
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `open-claim-email-${viewport.name}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  let code = "";
  let sentTo = "";
  const originalInfo = console.info;
  console.info = (...args) => {
    if (args[0] === "[email]" && typeof args[1]?.text === "string") {
      code = args[1].text.match(/\b(\d{6})\b/)?.[1] ?? code;
      sentTo = typeof args[1].to === "string" ? args[1].to : Array.isArray(args[1].to) ? args[1].to.join(",") : sentTo;
      if (code) return;
    }
    originalInfo(...args);
  };
  try {
    await page.getByRole("button", { name: "Send code" }).click();
    await page.locator("#claim-code").waitFor();
  } finally {
    console.info = originalInfo;
  }
  assert.match(code, /^\d{6}$/);
  if (sentTo) assert.equal(sentTo, enteredEmail);
  // The masked "sent to" shows the entered address, not the account email.
  await page.getByText("Enter the 6-digit code sent to o***@e***.com.").waitFor();
  if (screenshotDir) {
    await page.evaluate(() => document.querySelector("#claim-code")?.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: join(screenshotDir, "open-claim-code-desktop.png") });
  }
  await page.locator("#claim-code").fill(code);
  await page.getByRole("button", { name: "Verify code" }).click();
  await page.waitForURL(/\/looks\/.+\/edit$/);
  // A claimed look is an unpublished draft: Ready offers Save draft + Publish, not Save changes.
  await page.getByRole("button", { name: "Save draft", exact: true }).waitFor();
  await page.getByRole("button", { name: "Publish", exact: true }).waitFor();
  assert.equal(await page.getByText("Save changes").count(), 0, "unpublished draft edit should not show Save changes");

  const rows = await sql`select claimed_email, target_email, used_at from look_claims where id = ${claim.claimId}`;
  assert.equal(rows[0].claimed_email, enteredEmail);
  assert.equal(rows[0].target_email, null);
  assert.ok(rows[0].used_at);
  assert.equal(requests.some(({ url }) => url.includes("/api/v1/piece-events")), false);

  // Single use: the link now shows the neutral unavailable screen.
  await page.goto(`${base}/preview/${claim.token}`, { waitUntil: "domcontentloaded" });
  await page.getByText("This look is unavailable").waitFor();
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  console.log("ok - visitor claims an open look with a code sent to the email they entered");
} finally {
  await browser?.close();
  await vite.close();
}
