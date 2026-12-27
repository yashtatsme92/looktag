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
    pieces: [
      { x: 45, y: 40, name: "Wool coat", url: "https://www.zalando.de/coat" },
      { x: 65, y: 60, name: "Scarf", url: "" },
    ],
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
  await context.addCookies([
    { name: "lt_consent", value: "granted", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => requests.push({ url: request.url(), body: request.postData() || "" }));
  const previewResponse = await page.goto(`${base}/preview/${claim.token}`, { waitUntil: "domcontentloaded" });
  assert.match(previewResponse.headers()["cache-control"], /no-store/);
  assert.equal(previewResponse.headers()["referrer-policy"], "no-referrer");
  assert.match(previewResponse.headers()["x-robots-tag"], /noindex/);
  await page.getByText("Nothing is live yet").waitFor();
  assert.equal(await page.getByRole("heading", { name: "A coat for you" }).count(), 1);
  const coatPin = page.locator("[data-tag-pin]").filter({ hasText: "1" });
  const scarfPin = page.locator("[data-tag-pin]").filter({ hasText: "2" });
  assert.equal(await coatPin.getAttribute("data-image-x"), "45");
  assert.equal(await coatPin.getAttribute("data-image-y"), "40");
  await coatPin.click();
  assert.equal(await coatPin.getAttribute("aria-pressed"), "true");
  const shop = page.getByRole("link", { name: "Shop Zalando" });
  await shop.waitFor();
  assert.equal(await shop.getAttribute("href"), "https://www.zalando.de/coat");
  assert.match(await shop.getAttribute("rel"), /noreferrer/);
  await context.route("https://www.zalando.de/**", (route) => route.abort());
  const popupPromise = page.waitForEvent("popup");
  await shop.click();
  await (await popupPromise).close();
  await scarfPin.click();
  assert.equal(await scarfPin.getAttribute("aria-pressed"), "true");
  assert.equal(await shop.count(), 0);
  await page.getByRole("button", { name: /Wool coat/ }).last().click();
  // Piece thumbnails must show the look crop on desktop too (SSR images can load before hydration).
  await page.setViewportSize({ width: 1280, height: 800 });
  const previewThumbs = page.locator("#preview-pieces .piece-thumb");
  assert.equal(await previewThumbs.count(), 2);
  await page.waitForFunction(() => {
    const thumbs = [...document.querySelectorAll("#preview-pieces .piece-thumb")];
    return thumbs.length > 0 && thumbs.every((el) => {
      const img = el.querySelector("img");
      return el.getAttribute("data-crop-w") && img && getComputedStyle(img).visibility === "visible";
    });
  }, null, { timeout: 5000 });
  assert.equal(await coatPin.getAttribute("aria-pressed"), "true");
  await page.waitForTimeout(4200);
  assert.equal(requests.some(({ url }) => url.includes("/api/v1/piece-events")), false);
  assert.equal(requests.some(({ body }) => /looktag\.funnel\.(pin_tap|shop_outbound_click)/.test(body)), false);
  const stats = await sql`select * from look_piece_daily_stats where look_id = ${claim.lookId}`;
  assert.equal(stats.length, 0);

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
  // A claimed look is an unpublished draft: Ready offers Save draft + Publish, not Save changes.
  await page.getByRole("button", { name: "Save draft", exact: true }).waitFor();
  await page.getByRole("button", { name: "Publish", exact: true }).waitFor();
  assert.equal(await page.getByText("Save changes").count(), 0, "unpublished draft edit should not show Save changes");
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);

  // Claimed look appears in You → Drafts (not on Edit Profile) and can be published & unpublished.
  await page.goto(`${base}/settings/profile`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  assert.equal(await page.getByRole("heading", { name: "Not published" }).count(), 0, "Edit Profile should not show Not published section");

  await page.goto(`${base}/login?pane=drafts`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Not published" }).waitFor({ timeout: 10_000 });
  const unpubCard = page.locator(`article[data-look-id="${claim.lookId}"][data-look-state="unpublished"]`);
  const pubCard = page.locator(`article[data-look-id="${claim.lookId}"][data-look-state="published"]`);
  await unpubCard.waitFor({ timeout: 10_000 });

  let nativeConfirm = 0;
  page.on("dialog", async (dialog) => {
    nativeConfirm += 1;
    await dialog.dismiss();
  });

  const publishDialog = () => page.getByRole("dialog", { name: "Publish look?" });
  const unpublishDialog = () => page.getByRole("dialog", { name: "Unpublish look?" });

  await unpubCard.getByRole("button", { name: "Publish", exact: true }).click();
  await publishDialog().waitFor({ timeout: 10_000 });
  assert.equal(await publishDialog().getAttribute("aria-modal"), "true");
  assert.equal(await publishDialog().getAttribute("aria-labelledby"), "you-confirm-title");
  assert.match(await publishDialog().innerText(), /publicly visible on your profile and Looktag/);
  const focused = await page.evaluate(() => {
    const active = document.activeElement;
    return active?.getAttribute("role") === "dialog" || Boolean(active?.closest?.("[role=dialog]"));
  });
  assert.equal(focused, true, "focus moves into the publish dialog");
  for (const vp of [
    { name: "phone", width: 390, height: 844 },
    { name: "tablet", width: 834, height: 1112 },
    { name: "desktop", width: 1280, height: 800 },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const phone = vp.width < 768;
    await page.waitForFunction((expectPhone) => {
      const root = document.querySelector("[data-you-confirm]");
      if (!(root instanceof HTMLElement) || !root.isConnected) return false;
      const inScreen = root.parentElement?.id === "native-screen";
      if (Boolean(expectPhone) !== inScreen) return false;
      const dialog = root.querySelector('[role="dialog"]');
      if (!(dialog instanceof HTMLElement)) return false;
      const buttons = [...dialog.querySelectorAll("button")];
      const publish = buttons.find((button) => (button.textContent || "").trim() === "Publish");
      const cancel = buttons.find((button) => (button.textContent || "").trim() === "Cancel");
      if (!(publish instanceof HTMLElement) || !(cancel instanceof HTMLElement)) return false;
      const publishBox = publish.getBoundingClientRect();
      const cancelBox = cancel.getBoundingClientRect();
      return publishBox.width > 0 && publishBox.height >= 43 && cancelBox.width > 0 && cancelBox.height >= 43;
    }, phone);
    const publishBtn = publishDialog().getByRole("button", { name: "Publish", exact: true });
    const cancelBtn = publishDialog().getByRole("button", { name: "Cancel", exact: true });
    const publishBox = await publishBtn.boundingBox();
    const cancelBox = await cancelBtn.boundingBox();
    assert.ok(publishBox && publishBox.height >= 43, `${vp.name} Publish is at least 44px (${publishBox?.height})`);
    assert.ok(cancelBox && cancelBox.height >= 43, `${vp.name} Cancel is at least 44px (${cancelBox?.height})`);
    const host = await page.evaluate(() => document.querySelector("[data-you-confirm]")?.parentElement?.id || "");
    if (vp.width < 768) assert.equal(host, "native-screen", `${vp.name} dialog stays in the phone screen`);
    else assert.equal(host, "", `${vp.name} dialog portals to the page`);
  }
  await publishDialog().getByRole("button", { name: "Cancel", exact: true }).click();
  await publishDialog().waitFor({ state: "hidden" });
  await unpubCard.waitFor();
  assert.equal(await pubCard.count(), 0);
  const cancelled = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(cancelled.status, 404, "Cancel leaves the look unpublished");

  await unpubCard.getByRole("button", { name: "Publish", exact: true }).click();
  await publishDialog().waitFor();
  await page.keyboard.press("Escape");
  await publishDialog().waitFor({ state: "hidden" });
  const escaped = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(escaped.status, 404, "Escape leaves the look unpublished");

  await unpubCard.getByRole("button", { name: "Publish", exact: true }).click();
  await publishDialog().waitFor();
  await page.locator(".you-confirm-scrim").click({ position: { x: 8, y: 8 } });
  await publishDialog().waitFor({ state: "hidden" });

  await unpubCard.getByRole("button", { name: "Publish", exact: true }).click();
  await publishDialog().getByRole("button", { name: "Publish", exact: true }).click();
  await pubCard.waitFor({ timeout: 10_000 });
  await publishDialog().waitFor({ state: "hidden" });
  const pubRes = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(pubRes.status, 200, "Published look should be publicly readable via API");

  await pubCard.getByRole("button", { name: "Unpublish", exact: true }).click();
  await unpublishDialog().waitFor({ timeout: 10_000 });
  assert.match(await unpublishDialog().innerText(), /hidden from public pages/);
  assert.match(await unpublishDialog().innerText(), /Not published/);
  await unpublishDialog().getByRole("button", { name: "Cancel", exact: true }).click();
  await unpublishDialog().waitFor({ state: "hidden" });
  await pubCard.waitFor();
  const stillPublic = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(stillPublic.status, 200, "Cancel leaves the look published");

  await pubCard.getByRole("button", { name: "Unpublish", exact: true }).click();
  await unpublishDialog().getByRole("button", { name: "Unpublish", exact: true }).click();
  await unpubCard.waitFor({ timeout: 10_000 });
  await unpublishDialog().waitFor({ state: "hidden" });
  const unpubRes = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(unpubRes.status, 404, "Unpublished look should return 404 via public API");

  // Re-publish cleanly
  await unpubCard.getByRole("button", { name: "Publish", exact: true }).click();
  await publishDialog().getByRole("button", { name: "Publish", exact: true }).click();
  await pubCard.waitFor({ timeout: 10_000 });
  const repubRes = await fetch(`${base}/api/v1/looks/${claim.lookId}`);
  assert.equal(repubRes.status, 200, "Re-published look should be publicly readable again");
  assert.equal(nativeConfirm, 0, "publish and unpublish must not use window.confirm");

  console.log("ok - creator claims a private look, manages it in You tab, publishes and unpublishes");
} finally {
  await browser?.close();
  await vite.close();
}
