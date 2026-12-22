#!/usr/bin/env node
/**
 * Multi-photo looks: gallery chrome, slide vs pins, create strip, admin preview.
 * Writes docs/pr-previews/multi-photo/*.png
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createServer as createVite } from "vite";
import { chromium } from "playwright";
import sharp from "sharp";

process.env.DB_PROVIDER = "pglite";
process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
process.env.MIGRATE_LOOK_PHOTOS = "0";
process.env.VITE_AUTH_ENABLED = "true";
process.env.EMAIL_PROVIDER = "console";
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("hex");

const root = fileURLToPath(new URL("../..", import.meta.url));
const shotDir = join(root, "docs/pr-previews/multi-photo");
const stamp = randomBytes(4).toString("hex");
const adminEmail = `gallery-${stamp}@looktag.test`;
const password = randomBytes(18).toString("hex");
process.env.ADMIN_EMAIL = adminEmail;
process.env.ADMIN_EMAILS = adminEmail;
delete process.env.ADMIN_BOOTSTRAP;
delete process.env.ADMIN_BOOTSTRAP_PASSWORD;

mkdirSync(shotDir, { recursive: true });

async function jpegFile(name, color) {
  const path = join(tmpdir(), `${name}-${stamp}.jpg`);
  await sharp({ create: { width: 48, height: 64, channels: 3, background: color } }).jpeg().toFile(path);
  return path;
}

async function jpegData(color) {
  const bytes = await sharp({ create: { width: 48, height: 64, channels: 3, background: color } }).jpeg().toBuffer();
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

const widths = [390, 834, 1194, 1440];
const heightFor = (width) => (width === 390 ? 844 : width === 834 ? 1194 : width === 1194 ? 834 : 900);

const vite = await createVite({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let browser;
try {
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  process.env.BETTER_AUTH_URL = base;
  process.env.APP_URL = base;
  browser = await chromium.launch({ headless: true });

  async function contextFor(width, reduced = false) {
    const context = await browser.newContext({
      viewport: { width, height: heightFor(width) },
      reducedMotion: reduced ? "reduce" : "no-preference",
      locale: "en-GB",
    });
    await context.addCookies([
      { name: "lt_consent", value: "denied", url: base },
      { name: "lt_consent_basis", value: "explicit", url: base },
      { name: "lt_consent_v", value: "1", url: base },
    ]);
    return context;
  }

  const cover = await jpegData({ r: 180, g: 140, b: 90 });
  const extras = [
    await jpegData({ r: 20, g: 40, b: 80 }),
    await jpegData({ r: 80, g: 20, b: 20 }),
    await jpegData({ r: 20, g: 80, b: 40 }),
  ];

  const session = await contextFor(390);
  const page = await session.newPage();
  page.setDefaultTimeout(20_000);
  await page.goto(base, { waitUntil: "domcontentloaded" });
  const signup = await page.evaluate(async ({ email, password, stamp }) => {
    const response = await fetch("/api/auth/sign-up/email", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Gallery E2E", email, password, username: `gallery${stamp}` }),
    });
    return response.ok;
  }, { email: adminEmail, password, stamp });
  console.log("signup", signup);
  assert.equal(signup, true, "signup");
  const signin = await page.evaluate(async ({ email, password }) => {
    const response = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return { ok: response.ok, token: response.headers.get("set-auth-token") };
  }, { email: adminEmail, password });
  assert.equal(signin.ok, true, "sign-in");
  assert.ok(signin.token, "session token");

  const created = await page.evaluate(async ({ cover }) => {
    const response = await fetch("/api/v1/looks", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Four photo coat",
        imageSrc: cover,
        tags: [{
          id: "pin-coat",
          x: 40,
          y: 40,
          name: "Coat",
          brand: "Atelier",
          price: "",
          currency: "EUR",
          url: "https://www.example.com/coat",
          retailerId: "example",
        }],
      }),
    });
    return response.json();
  }, { cover });
  console.log("created", created.id || created.error);
  assert.equal(created.error, undefined, JSON.stringify(created));
  let look = created;
  for (const imageSrc of extras) {
    const slides = (look.gallery ?? []).map((slide) => ({ id: slide.id }));
    slides.push({ imageSrc });
    look = await page.evaluate(async ({ id, slides }) => {
      const response = await fetch(`/api/v1/looks/${id}/gallery`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slides }),
      });
      return response.json();
    }, { id: look.id, slides });
    assert.equal(look.error, undefined, JSON.stringify(look));
  }
  console.log("gallery", look.gallery?.length, look.error);
  assert.equal(look.gallery.length, 3);

  async function clientReady(view) {
    await view.waitForFunction(() => document.querySelector(".web-nav-avatar"));
  }

  async function slideShows(view, label) {
    await view.locator(`.look-gallery-slide[data-active="true"][aria-label="${label}"]`).waitFor();
    await view.waitForFunction((wanted) => {
      const track = document.querySelector(".look-gallery-track");
      const slide = document.querySelector(`.look-gallery-slide[aria-label="${wanted}"]`);
      if (!(track instanceof HTMLElement) || !(slide instanceof HTMLElement)) return false;
      const tr = track.getBoundingClientRect();
      const sr = slide.getBoundingClientRect();
      if (tr.width < 8 || sr.width < 8) return false;
      if (Math.abs(slide.offsetLeft - track.scrollLeft) > 2) return false;
      const overlap = Math.min(tr.right, sr.right) - Math.max(tr.left, sr.left);
      if (overlap / tr.width <= 0.95) return false;
      const img = slide.querySelector("img");
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    }, label);
  }

  async function shootLook(width, reduced = false) {
    const ctx = await contextFor(width, reduced);
    const cookies = await session.cookies();
    await ctx.addCookies(cookies);
    const view = await ctx.newPage();
    view.setDefaultTimeout(20_000);
    await view.goto(`${base}/looks/${look.id}`, { waitUntil: "domcontentloaded" });
    await clientReady(view);
    await view.locator(".look-gallery").waitFor();
    await slideShows(view, "Photo 1 of 4");
    const label = reduced ? `${width}-reduce` : String(width);
    await view.screenshot({ path: join(shotDir, `look-${label}-slide1.png`) });
    const activePins = () => view.locator('.look-gallery-slide[data-active="true"] .tag-pin').count();
    assert.ok(await activePins() > 0, `pins on slide 1 at ${width}`);
    if (width >= 768) {
      await view.getByText("1 pin", { exact: true }).waitFor();
      const shop = view.locator(".wide-prow .wide-btn-primary").first();
      const background = await shop.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.notEqual(background, "rgba(0, 0, 0, 0)", `shop filled at ${width}`);
    }
    if (width < 768) {
      await view.locator(".look-gallery-track").evaluate((el) => {
        el.style.scrollSnapType = "none";
        el.scrollLeft = el.clientWidth * 2;
        el.dispatchEvent(new Event("scroll", { bubbles: true }));
      });
    } else {
      const next = view.getByRole("button", { name: "Next photo" });
      await next.evaluate((button) => button.click());
      await next.evaluate((button) => button.click());
    }
    await slideShows(view, "Photo 3 of 4");
    assert.equal(await activePins(), 0, `no pins on slide 3 at ${width}`);
    await view.getByRole("button", { name: /^Shop/ }).first().waitFor();
    await view.screenshot({ path: join(shotDir, `look-${label}-slide3.png`) });
    await ctx.close();
  }

  for (const width of widths) await shootLook(width);
  await shootLook(390, true);
  await shootLook(1440, true);

  const single = await contextFor(390);
  const singlePage = await single.newPage();
  await singlePage.goto(`${base}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
  await singlePage.locator(".look-plate-canvas, .wide-plate-canvas").first().waitFor();
  assert.equal(await singlePage.locator(".look-gallery").count(), 0);
  for (const width of widths) {
    await singlePage.setViewportSize({ width, height: heightFor(width) });
    if (width >= 768) {
      await singlePage.waitForFunction(
        (chrome) =>
          document.documentElement.getAttribute("data-chrome") === chrome &&
          Boolean(document.querySelector(".wide-look .wide-plate")),
        width >= 1024 ? "desktop" : "tablet",
      );
    } else {
      await singlePage.waitForFunction(
        () =>
          document.documentElement.getAttribute("data-chrome") === "phone" &&
          Boolean(document.querySelector(".look-plate")),
      );
    }
    await singlePage.screenshot({ path: join(shotDir, `look-single-${width}.png`) });
  }
  await single.close();

  const create = await contextFor(390);
  await create.addCookies(await session.cookies());
  const createPage = await create.newPage();
  createPage.setDefaultTimeout(20_000);
  const coverFile = await jpegFile("cover", { r: 180, g: 140, b: 90 });
  const extraFiles = [
    await jpegFile("e1", { r: 10, g: 20, b: 80 }),
    await jpegFile("e2", { r: 80, g: 10, b: 10 }),
    await jpegFile("e3", { r: 10, g: 80, b: 40 }),
  ];
  await createPage.goto(`${base}/create`, { waitUntil: "domcontentloaded" });
  await clientReady(createPage);
  await createPage.locator('input[accept="image/jpeg,image/png,image/webp,image/gif"]').setInputFiles(coverFile);
  await createPage.locator(".crop-use").click();
  await createPage.locator(".create-plate-canvas").click({ position: { x: 80, y: 120 } });
  const piece = createPage.getByRole("dialog", { name: "Edit piece" });
  await piece.waitFor();
  await piece.getByLabel("Piece").fill("Coat");
  await piece.getByRole("button", { name: "Done" }).click();
  await createPage.locator(".create-btn-done").click();
  await createPage.locator("#create-title").fill("Gallery create");
  await createPage.getByLabel("Add photo").setInputFiles(extraFiles);
  await createPage.getByText("4 of 6").waitFor();
  const viewport = createPage.viewportSize();
  for (const target of [createPage.locator(".photo-strip-tile").nth(3), createPage.locator(".photo-strip-add")]) {
    const box = await target.boundingBox();
    assert.ok(box, "photo strip tile");
    assert.ok(box.x >= -1 && box.x + box.width <= (viewport?.width ?? 390) + 1, `strip clipped at ${box.x}+${box.width}`);
  }
  await createPage.screenshot({ path: join(shotDir, "create-photos-390.png") });
  await createPage.getByRole("button", { name: "Set as cover" }).first().click();
  await createPage.getByRole("dialog", { name: "Pins are placed on your current cover." }).waitFor();
  await createPage.screenshot({ path: join(shotDir, "hero-swap-390.png") });
  await createPage.getByRole("button", { name: "Move pins" }).click();
  await createPage.getByText("Pin pieces").waitFor();
  await createPage.setViewportSize({ width: 1440, height: 900 });
  await createPage.getByRole("button", { name: "Done" }).click();
  await createPage.getByText("4 of 6").waitFor();
  await createPage.screenshot({ path: join(shotDir, "create-photos-1440.png") });
  await create.close();

  const claimFiles = [coverFile, ...extraFiles];
  const admin = await contextFor(1440);
  await admin.addCookies(await session.cookies());
  await admin.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) {
      await route.continue();
      return;
    }
    await route.continue({
      headers: { ...route.request().headers(), authorization: `Bearer ${signin.token}` },
    });
  });
  const adminPage = await admin.newPage();
  adminPage.setDefaultTimeout(20_000);
  await adminPage.addInitScript((token) => {
    sessionStorage.setItem("grok-auth.bearer-token", token);
  }, signin.token);
  const database = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await database.getSql();
  const userRows = await sql`select id from "user" where email = ${adminEmail} limit 1`;
  await sql`update "user" set "emailVerified" = true where id = ${userRows[0].id}`;
  await sql`delete from "account" where "userId" = ${userRows[0].id} and "providerId" = 'credential'`;
  await adminPage.goto(`${base}/admin/claims`, { waitUntil: "domcontentloaded" });
  await clientReady(adminPage);
  await adminPage.getByLabel("Photo", { exact: true }).setInputFiles(claimFiles[0]);
  await adminPage.getByText("Cover", { exact: true }).waitFor();
  await adminPage.getByLabel("Add photo").setInputFiles(claimFiles.slice(1));
  await adminPage.getByText("4 of 6").waitFor();
  await adminPage.getByRole("button", { name: "Add pin" }).click();
  await adminPage.getByLabel("Piece name").fill("Coat");
  await adminPage.getByLabel("Product URL").fill("https://www.example.com/coat");
  await adminPage.getByLabel("Title").fill(`Gallery claim ${stamp}`);
  await adminPage.getByLabel("Creator handle").fill(`gallery${stamp}`);
  await adminPage.getByRole("checkbox", { name: /Open claim/ }).check();
  await adminPage.getByLabel("Source post URL").fill("https://www.example.com/post");
  await adminPage.locator(".photo-strip").scrollIntoViewIfNeeded();
  await adminPage.screenshot({ path: join(shotDir, "admin-claims-photos-1440.png") });
  await adminPage.getByRole("button", { name: "Create claim" }).click();
  await adminPage.locator("#claim-link").waitFor();
  const claimUrl = await adminPage.locator("#claim-link").inputValue();
  const preview = await contextFor(390);
  const previewPage = await preview.newPage();
  await previewPage.goto(claimUrl, { waitUntil: "domcontentloaded" });
  await previewPage.waitForFunction(() => {
    const html = document.documentElement;
    if (html.classList.contains("route-pending")) return false;
    if (!html.classList.contains("boot-done")) return false;
    const img = document.querySelector(".look-gallery img");
    if (!(img instanceof HTMLImageElement) || !img.complete || img.naturalWidth === 0) return false;
    let node = img;
    while (node) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.5) return false;
      node = node.parentElement;
    }
    const rect = img.getBoundingClientRect();
    return rect.width > 200 && rect.height > 200 && rect.top < window.innerHeight && rect.bottom > 80;
  });
  await previewPage.screenshot({ path: join(shotDir, "preview-390.png") });
  await preview.close();
  await admin.close();
  await session.close();
  console.log("multi-photo e2e ok");
} finally {
  await browser?.close();
  await vite.close();
}
