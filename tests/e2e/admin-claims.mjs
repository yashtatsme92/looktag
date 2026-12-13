#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createServer as createVite } from "vite";
import { chromium } from "playwright";

process.env.DB_PROVIDER = "pglite";
process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
process.env.MIGRATE_LOOK_PHOTOS = "0";
process.env.VITE_AUTH_ENABLED = "true";
process.env.EMAIL_PROVIDER = "console";
delete process.env.ADMIN_BOOTSTRAP;
delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("hex");

const root = fileURLToPath(new URL("../..", import.meta.url));
const screenshotDir = join(root, "docs/pr-previews/admin-claims");
const stamp = randomBytes(5).toString("hex");
const adminEmail = `admin-claims-${stamp}@looktag.test`;
const signinPassword = randomBytes(24).toString("hex");
process.env.ADMIN_EMAIL = adminEmail;
process.env.ADMIN_EMAILS = adminEmail;

const title = `A coat for ${stamp}`;
const handle = `claimcreator${stamp}`;
const pinName = "E2E camel coat";
const productUrl = "https://www.zalando.de/e2e-camel-coat";
const creatorEmail = `creator-${stamp}@example.com`;
const viewports = [
  { name: "390x844", width: 390, height: 844 },
  { name: "834x1194", width: 834, height: 1194 },
  { name: "1280x800", width: 1280, height: 800 },
];

const vite = await createVite({
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "silent",
});
let browser;
try {
  const database = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await database.getSql();
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  process.env.BETTER_AUTH_URL = base;
  process.env.APP_URL = base;
  mkdirSync(screenshotDir, { recursive: true });

  browser = await chromium.launch({ headless: true });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: "en-GB",
  });
  await context.addCookies([
    { name: "lt_consent", value: "denied", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto(base, { waitUntil: "domcontentloaded" });

  // Create a normal account/session, then turn it into the test's verified,
  // allowlisted, non-password admin fixture. Never bootstrap an admin password.
  const signup = await page.evaluate(async ({ email, password, stamp }) => {
    const response = await fetch("/api/auth/sign-up/email", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Claims E2E Admin",
        email,
        password,
        username: `claimadmin${stamp}`,
      }),
    });
    return response.ok;
  }, { email: adminEmail, password: signinPassword, stamp });
  assert.equal(signup, true, "test admin signup should succeed");
  const signin = await page.evaluate(async ({ email, password }) => {
    const response = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return { ok: response.ok, sessionToken: response.headers.get("set-auth-token") };
  }, { email: adminEmail, password: signinPassword });
  assert.equal(signin.ok, true, "test admin sign-in should succeed");
  assert.ok(signin.sessionToken, "test sign-in should establish an authenticated session");
  const userRows = await sql`select id from "user" where email = ${adminEmail} limit 1`;
  assert.ok(userRows[0]?.id, "test admin fixture should exist");
  await sql`update "user" set "emailVerified" = true where id = ${userRows[0].id}`;
  await sql`delete from "account" where "userId" = ${userRows[0].id} and "providerId" = 'credential'`;
  await page.evaluate((token) => {
    sessionStorage.setItem("grok-auth.bearer-token", token);
  }, signin.sessionToken);
  await context.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin !== base) {
      await route.continue();
      return;
    }
    await route.continue({
      headers: {
        ...route.request().headers(),
        authorization: "Bearer " + signin.sessionToken,
      },
    });
  });

  // Also assert the route itself is concealed during a signed-out top-level GET.
  const signedOutContext = await browser.newContext({ locale: "en-GB" });
  const signedOutPage = await signedOutContext.newPage();
  const signedOutResponse = await signedOutPage.goto(`${base}/admin/claims`, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(signedOutResponse?.status(), 404, "signed-out /admin/claims should return HTTP 404");
  await signedOutContext.close();

  const claimsResponse = await page.goto(`${base}/admin/claims`, { waitUntil: "domcontentloaded" });
  assert.equal(claimsResponse?.status(), 200, "authenticated admin claims page should load");
  await page.getByRole("heading", { name: "Creator claims" }).waitFor();
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  await page.getByLabel("Photo", { exact: true }).setInputFiles(join(root, "public/looks/sunday-coat.webp"));
  const photoImage = page.locator("form img").first();
  await photoImage.waitFor({ state: "visible" });
  const photoCanvas = photoImage.locator("xpath=../..");
  await photoCanvas.waitFor({ state: "visible" });
  await photoImage.evaluate((image) => image.decode());
  const canvasBounds = await photoCanvas.boundingBox();
  assert.ok(canvasBounds, "uploaded photo canvas should have layout bounds");
  await photoCanvas.click({
    position: { x: canvasBounds.width * 0.35, y: canvasBounds.height * 0.4 },
  });
  const editorPin = page.locator("[data-tag-pin]").first();
  await editorPin.waitFor({ state: "visible" });
  const savedX = Number(await editorPin.getAttribute("data-image-x"));
  const savedY = Number(await editorPin.getAttribute("data-image-y"));
  assert.ok(Number.isFinite(savedX) && Number.isFinite(savedY), "photo tap should save pin coordinates");
  assert.ok(Math.abs(savedX - 50) > 1 || Math.abs(savedY - 50) > 1, "pin should use the tapped photo position");
  await page.getByLabel("Piece name").fill(pinName);
  await page.getByLabel("Product URL").fill(productUrl);
  await page.getByLabel("Brand").fill("Zalando");
  await page.getByLabel("Retailer").fill("zalando");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption").fill("A private preview with a shop-ready pin.");
  await page.getByLabel("Creator handle").fill(handle);
  await page.getByLabel("Creator email").fill(creatorEmail);
  await page.getByLabel("Source post URL").fill("https://social.example/admin-claims-e2e");
  await page.getByLabel("Photo credit").fill("Shared with permission");
  await page.getByLabel("Consent note").fill("E2E private preview");
  await page.getByRole("button", { name: "Create claim" }).click();

  const claimLink = page.getByLabel("Claim link");
  await claimLink.waitFor({ state: "visible" });
  const claimUrl = await claimLink.inputValue();
  const previewUrl = new URL(claimUrl);
  assert.equal(previewUrl.origin, base);
  assert.match(previewUrl.pathname, /^\/preview\/[^/]+$/);

  await page.goto(claimUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: title }).waitFor();
  await page.locator('html[data-route-ready="true"]').waitFor({ state: "attached" });
  const pin = page.locator(`[data-tag-pin][aria-label="${pinName}"]`);
  await pin.waitFor({ state: "visible" });
  const previewX = Number(await pin.getAttribute("data-image-x"));
  const previewY = Number(await pin.getAttribute("data-image-y"));
  assert.ok(Math.abs(previewX - savedX) < 0.01, "preview should preserve the pin's saved horizontal position");
  assert.ok(Math.abs(previewY - savedY) < 0.01, "preview should preserve the pin's saved vertical position");
  await pin.click();
  assert.equal(await pin.getAttribute("aria-pressed"), "true", "pin click should select the preview piece");
  const retailerLink = page.getByRole("link", { name: /Shop Zalando/i });
  await retailerLink.waitFor({ state: "visible" });
  assert.equal(await retailerLink.getAttribute("href"), productUrl);

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator(`[data-tag-pin][aria-label="${pinName}"]`).waitFor({ state: "visible" });
    await page.screenshot({
      path: join(screenshotDir, `preview-${viewport.name}.png`),
      fullPage: false,
    });
  }

  await page.goto(`${base}/admin/claims`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Creator claims" }).waitFor();
  assert.equal(await page.getByLabel("Claim link").count(), 0, "claim link should not return after leaving the page");
  assert.equal((await page.locator("body").innerText()).includes(previewUrl.pathname), false);

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("heading", { name: "Creator claims" }).waitFor();
    await page.screenshot({
      path: join(screenshotDir, `admin-${viewport.name}.png`),
      fullPage: false,
    });
  }

  const invalidPreview = await context.newPage();
  await invalidPreview.goto(`${base}/preview/invalid-e2e-claim-token`, { waitUntil: "domcontentloaded" });
  await invalidPreview.getByRole("heading", { name: "This look is unavailable" }).waitFor();
  console.log("ok - admin creates a photo claim, private preview exposes its pin and retailer link, and signed-out admin access returns 404");
} finally {
  await browser?.close();
  await vite.close();
}
