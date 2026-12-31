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
import { chromium, devices, webkit } from "playwright";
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
    const phone = width < 768;
    const context = await browser.newContext({
      viewport: { width, height: heightFor(width) },
      reducedMotion: reduced ? "reduce" : "no-preference",
      locale: "en-GB",
      hasTouch: phone,
      isMobile: phone,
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

  const extrasSix = [
    ...extras,
    await jpegData({ r: 90, g: 70, b: 20 }),
    await jpegData({ r: 30, g: 50, b: 90 }),
  ];
  const createdSix = await page.evaluate(async ({ cover }) => {
    const response = await fetch("/api/v1/looks", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Six photo coat",
        imageSrc: cover,
        tags: [{
          id: "pin-coat-six",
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
  assert.equal(createdSix.error, undefined, JSON.stringify(createdSix));
  let lookSix = createdSix;
  for (const imageSrc of extrasSix) {
    const slides = (lookSix.gallery ?? []).map((slide) => ({ id: slide.id }));
    slides.push({ imageSrc });
    lookSix = await page.evaluate(async ({ id, slides }) => {
      const response = await fetch(`/api/v1/looks/${id}/gallery`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slides }),
      });
      return response.json();
    }, { id: lookSix.id, slides });
    assert.equal(lookSix.error, undefined, JSON.stringify(lookSix));
  }
  assert.equal(lookSix.gallery.length, 5);

  async function clientReady(view) {
    await view.waitForFunction(() => document.querySelector(".web-nav-avatar"));
  }

  async function galleryReady(view) {
    await view.waitForFunction(() => document.documentElement.classList.contains("boot-done") && document.documentElement.classList.contains("boot-react") && !document.documentElement.classList.contains("route-pending"));
    await view.locator(".look-gallery-track").waitFor();
    await view.waitForFunction(() => {
      const track = document.querySelector(".look-gallery-track");
      const img = document.querySelector(".look-gallery img");
      return track instanceof HTMLElement && track.clientWidth > 8 && img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    });
  }

  async function currentSlide(view) {
    return view.evaluate(() => {
      const track = document.querySelector(".look-gallery-track");
      const active = document.querySelector('.look-gallery-slide[data-active="true"]');
      const label = active?.getAttribute("aria-label") || "";
      const match = /Photo (\d+) of (\d+)/.exec(label);
      return {
        index: match ? Number(match[1]) - 1 : -1,
        count: match ? Number(match[2]) : 0,
        scrollLeft: track instanceof HTMLElement ? track.scrollLeft : -1,
        width: track instanceof HTMLElement ? track.clientWidth : 0,
        label,
      };
    });
  }

  async function instrumentTrack(view) {
    await view.evaluate(() => {
      const track = document.querySelector(".look-gallery-track");
      if (!(track instanceof HTMLElement)) throw new Error("missing gallery track");
      const state = {
        calls: [],
        touching: false,
        gesture: false,
        touchStartAt: 0,
        scrollEndAt: 0,
        samples: [],
      };
      window.__galleryScroll = state;
      const original = track.scrollTo.bind(track);
      track.scrollTo = (...args) => {
        const left = typeof args[0] === "object" && args[0] ? args[0].left : args[1] ?? args[0];
        state.calls.push({ at: performance.now(), duringGesture: state.gesture, left, scrollLeft: track.scrollLeft });
        return original(...args);
      };
      const markStart = () => {
        state.touching = true;
        state.gesture = true;
        state.touchStartAt = performance.now();
        state.scrollEndAt = 0;
      };
      const markRelease = () => {
        state.touching = false;
      };
      track.addEventListener("touchstart", markStart, { passive: true });
      track.addEventListener("pointerdown", markStart, { passive: true });
      track.addEventListener("touchend", markRelease, { passive: true });
      track.addEventListener("pointerup", markRelease, { passive: true });
      track.addEventListener("touchcancel", markRelease, { passive: true });
      track.addEventListener("pointercancel", markRelease, { passive: true });
      track.addEventListener("scroll", () => {
        state.samples.push({ at: performance.now(), left: track.scrollLeft });
      }, { passive: true });
      track.addEventListener("scrollend", () => {
        if (!state.touching) {
          state.gesture = false;
          state.scrollEndAt = performance.now();
        }
      });
    });
  }

  async function waitForScrollEnd(view) {
    await view.waitForFunction(() => {
      const state = window.__galleryScroll;
      const track = document.querySelector(".look-gallery-track");
      if (!(track instanceof HTMLElement)) return false;
      if (state?.scrollEndAt) return true;
      return Math.abs(track.scrollLeft - Math.round(track.scrollLeft / Math.max(track.clientWidth, 1)) * track.clientWidth) <= 2;
    }, null, { timeout: 4000 }).catch(() => {});
    await view.waitForTimeout(80);
  }

  async function cdpSwipe(view, { fraction, kind, direction = 1 }) {
    const box = await view.locator(".look-gallery-track").boundingBox();
    assert.ok(box, "gallery track box");
    const y = Math.round(box.y + box.height * 0.55);
    const startX = direction > 0
      ? Math.round(box.x + box.width * 0.82)
      : Math.round(box.x + box.width * 0.18);
    const distance = Math.round(box.width * fraction);
    const endX = direction > 0 ? startX - distance : startX + distance;
    const steps = kind === "flick" ? 4 : kind === "short" ? 10 : 16;
    const pause = kind === "flick" ? 8 : kind === "short" ? 18 : 28;
    const client = await view.context().newCDPSession(view);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: startX, y, id: 1 }],
    });
    for (let step = 1; step <= steps; step += 1) {
      const x = Math.round(startX + (endX - startX) * (step / steps));
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y, id: 1 }],
      });
      await view.waitForTimeout(pause);
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await client.detach();
  }

  async function swipeGallery(view, spec) {
    const before = await currentSlide(view);
    await cdpSwipe(view, spec);
    await waitForScrollEnd(view);
    const after = await currentSlide(view);
    return { before, after };
  }

  async function assertSwipeAdvancesAtMostOne(view, spec, label) {
    await instrumentTrack(view);
    const before = await currentSlide(view);
    await view.evaluate(() => {
      const state = window.__galleryScroll;
      state.calls = [];
      state.samples = [];
      state.scrollEndAt = 0;
    });
    await cdpSwipe(view, spec);
    await waitForScrollEnd(view);
    const after = await currentSlide(view);
    const probe = await view.evaluate(() => window.__galleryScroll);
    const startAt = probe.touchStartAt || 0;
    const endAt = probe.scrollEndAt || Number.POSITIVE_INFINITY;
    const during = (probe.calls || []).filter((call) => call.at >= startAt && call.at <= endAt + 1);
    assert.equal(during.length, 0, `${label}: scrollTo during swipe ${JSON.stringify(during)}`);
    const delta = after.index - before.index;
    assert.ok(delta >= 0 && delta <= 1, `${label}: moved ${delta} slides (${before.label} -> ${after.label})`);
    assert.ok(Math.abs(after.scrollLeft - after.index * after.width) <= 3, `${label}: settled at ${after.scrollLeft}, expected ${after.index * after.width}`);
    const maxLeft = Math.max(before.scrollLeft, ...(probe.samples || []).map((sample) => sample.left), after.scrollLeft);
    assert.ok(maxLeft <= (before.index + 1) * before.width + 8, `${label}: bounced or overshot to ${maxLeft}`);
    return after;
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
    if (width >= 1024) {
      await view.getByText("1 pin", { exact: true }).waitFor();
      const shop = view.locator(".wide-prow .wide-btn-primary").first();
      const background = await shop.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.notEqual(background, "rgba(0, 0, 0, 0)", `shop filled at ${width}`);
    }
    if (width >= 768 && width < 1024) {
      await view.locator(".look-plate-dock .look-plate-shop").waitFor();
    }
    if (width < 768) {
      await swipeGallery(view, { kind: "slow", fraction: 0.7 });
      await swipeGallery(view, { kind: "slow", fraction: 0.7 });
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
    if (width >= 1024) {
      await singlePage.waitForFunction(
        () =>
          document.documentElement.getAttribute("data-chrome") === "desktop" &&
          Boolean(document.querySelector(".wide-look .wide-plate")),
      );
    } else {
      await singlePage.waitForFunction(
        (chrome) =>
          document.documentElement.getAttribute("data-chrome") === chrome &&
          Boolean(document.querySelector(".look-plate")),
        width >= 768 ? "tablet" : "phone",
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
  await createPage.locator('input[data-picker="library"]').setInputFiles(coverFile);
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
  const previewFourUrl = claimUrl;

  const extraSixFiles = [
    ...claimFiles,
    await jpegFile("e4", { r: 90, g: 70, b: 20 }),
    await jpegFile("e5", { r: 30, g: 50, b: 90 }),
  ];
  await adminPage.goto(`${base}/admin/claims`, { waitUntil: "domcontentloaded" });
  await clientReady(adminPage);
  await adminPage.getByLabel("Photo", { exact: true }).setInputFiles(extraSixFiles[0]);
  await adminPage.getByText("Cover", { exact: true }).waitFor();
  await adminPage.getByLabel("Add photo").setInputFiles(extraSixFiles.slice(1));
  await adminPage.getByText("6 of 6").waitFor();
  await adminPage.getByRole("button", { name: "Add pin" }).click();
  await adminPage.getByLabel("Piece name").fill("Coat");
  await adminPage.getByLabel("Product URL").fill("https://www.example.com/coat");
  await adminPage.getByLabel("Title").fill(`Gallery claim six ${stamp}`);
  await adminPage.getByLabel("Creator handle").fill(`gallery${stamp}`);
  await adminPage.getByRole("checkbox", { name: /Open claim/ }).check();
  await adminPage.getByLabel("Source post URL").fill("https://www.example.com/post");
  await adminPage.getByRole("button", { name: "Create claim" }).click();
  await adminPage.locator("#claim-link").waitFor();
  const previewSixUrl = await adminPage.locator("#claim-link").inputValue();
  await preview.close();
  await admin.close();

  async function openPhone(url) {
    const context = await contextFor(390);
    if (url.includes("/looks/")) await context.addCookies(await session.cookies());
    const view = await context.newPage();
    view.setDefaultTimeout(20_000);
    await view.goto(url, { waitUntil: "domcontentloaded" });
    if (url.includes("/looks/")) await clientReady(view);
    await galleryReady(view);
    await view.locator(".look-gallery").waitFor();
    return { context, view };
  }

  async function reopenPhone(view, url) {
    await view.goto(url, { waitUntil: "domcontentloaded" });
    if (url.includes("/looks/")) await clientReady(view);
    await galleryReady(view);
    await view.locator(".look-gallery").waitFor();
  }

  async function assertFraming(view, label) {
    const frame = await view.evaluate(() => {
      const img = document.querySelector(".look-gallery-img, .look-gallery-slide img, .look-plate-canvas img, .look-gallery canvas");
      const slide = document.querySelector(".look-gallery-slide, .look-plate-canvas, .wide-plate-canvas");
      const target = img instanceof HTMLElement ? img : slide;
      if (!(target instanceof HTMLElement)) return null;
      const rect = target.getBoundingClientRect();
      return { width: rect.width, height: rect.height, ratio: rect.height / rect.width };
    });
    assert.ok(frame && frame.width > 200, `${label}: photo visible`);
    assert.ok(Math.abs(frame.ratio - 4 / 3) < 0.08, `${label}: expected 3:4 framing, got ${frame.ratio}`);
  }

  async function runPhoneSwipeSuite(url, photoCount, surface) {
    const { context, view } = await openPhone(url);
    await slideShows(view, `Photo 1 of ${photoCount}`);
    await assertFraming(view, `${surface} ${photoCount} cover`);
    await assertSwipeAdvancesAtMostOne(view, { kind: "slow", fraction: 0.7 }, `${surface} ${photoCount} slow 70%`);
    const afterSlow = await currentSlide(view);
    assert.equal(afterSlow.index, 1, `${surface} ${photoCount} slow 70% should land on slide 2`);
    await reopenPhone(view, url);
    await slideShows(view, `Photo 1 of ${photoCount}`);
    await assertSwipeAdvancesAtMostOne(view, { kind: "flick", fraction: 0.72 }, `${surface} ${photoCount} flick`);
    const afterFlick = await currentSlide(view);
    assert.ok(afterFlick.index <= 1, `${surface} ${photoCount} flick jumped to ${afterFlick.label}`);
    await reopenPhone(view, url);
    await slideShows(view, `Photo 1 of ${photoCount}`);
    await assertSwipeAdvancesAtMostOne(view, { kind: "short", fraction: 0.3 }, `${surface} ${photoCount} short 30%`);
    await reopenPhone(view, url);
    await slideShows(view, `Photo 1 of ${photoCount}`);
    await instrumentTrack(view);
    for (let step = 1; step <= 3; step += 1) {
      const before = await currentSlide(view);
      await view.evaluate(() => {
        window.__galleryScroll.calls = [];
        window.__galleryScroll.scrollEndAt = 0;
      });
      await cdpSwipe(view, { kind: "flick", fraction: 0.72 });
      await waitForScrollEnd(view);
      const after = await currentSlide(view);
      const probe = await view.evaluate(() => window.__galleryScroll);
      const during = (probe.calls || []).filter((call) => call.duringGesture);
      assert.equal(during.length, 0, `${surface} ${photoCount} consecutive swipe ${step} called scrollTo`);
      assert.equal(after.index, before.index + 1, `${surface} ${photoCount} consecutive swipe ${step}: ${before.label} -> ${after.label}`);
    }
    if (surface === "preview") {
      await reopenPhone(view, url);
      await slideShows(view, `Photo 1 of ${photoCount}`);
      await swipeGallery(view, { kind: "slow", fraction: 0.7 });
      await slideShows(view, `Photo 2 of ${photoCount}`);
      const piece = view.getByRole("button", { name: /Coat/ }).first();
      await piece.scrollIntoViewIfNeeded();
      await piece.click();
      await slideShows(view, `Photo 1 of ${photoCount}`);
    }
    await context.close();
  }

  await runPhoneSwipeSuite(`${base}/looks/${look.id}`, 4, "look");
  await runPhoneSwipeSuite(`${base}/looks/${lookSix.id}`, 6, "look");
  await runPhoneSwipeSuite(previewFourUrl, 4, "preview");
  await runPhoneSwipeSuite(previewSixUrl, 6, "preview");

  async function slideImageLoading(view) {
    return view.evaluate(() =>
      [...document.querySelectorAll(".look-gallery-slide img")].map((img) => ({
        gallery: img.classList.contains("look-gallery-img"),
        loading: img.getAttribute("loading"),
      })),
    );
  }

  async function slide1PinCount(view, photoCount) {
    return view.locator(`.look-gallery-slide[aria-label="Photo 1 of ${photoCount}"] .tag-pin`).count();
  }

  async function watchSlideLoading(view) {
    await view.evaluate(() => {
      const images = [...document.querySelectorAll(".look-gallery-slide img")];
      const state = {
        initial: images.map((img) => ({
          gallery: img.classList.contains("look-gallery-img"),
          loading: img.getAttribute("loading"),
        })),
        mutations: [],
      };
      window.__galleryLoading = state;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "attributes" && record.attributeName === "loading") {
            state.mutations.push({
              from: record.oldValue,
              to: record.target.getAttribute("loading"),
            });
          }
        }
      });
      for (const img of images) {
        observer.observe(img, { attributes: true, attributeFilter: ["loading"], attributeOldValue: true });
      }
    });
  }

  async function assertSlideLoadingStable(view, label) {
    const current = await slideImageLoading(view);
    const state = await view.evaluate(() => window.__galleryLoading);
    assert.ok(current.length > 0, `${label}: gallery slide images`);
    assert.ok(
      current.filter((entry) => entry.gallery).every((entry) => entry.loading === "eager"),
      `${label}: slide img loading ${JSON.stringify(current)}`,
    );
    assert.deepEqual(current, state?.initial ?? current, `${label}: slide img loading snapshot changed`);
    assert.equal((state?.mutations || []).length, 0, `${label}: slide img loading mutated ${JSON.stringify(state?.mutations)}`);
  }

  async function assertPhoneCounterLayer(view, photoCount, index, label) {
    const pill = await view.evaluate(() => {
      const phone = document.querySelector(".look-gallery-phone");
      const count = document.querySelector(".look-gallery-count");
      if (!(phone instanceof HTMLElement) || !(count instanceof HTMLElement)) return null;
      const style = getComputedStyle(phone);
      return {
        text: count.textContent?.trim() ?? "",
        display: style.display,
        transform: style.transform,
        willChange: style.willChange,
        visible: style.display !== "none" && count.getBoundingClientRect().width > 0,
      };
    });
    assert.ok(pill, `${label}: phone counter`);
    assert.equal(pill.text, `${index + 1} / ${photoCount}`, `${label}: counter text`);
    assert.equal(pill.visible, true, `${label}: counter visible`);
    assert.notEqual(pill.transform, "none", `${label}: counter layer transform`);
    assert.match(pill.willChange, /transform/, `${label}: counter will-change`);
  }

  async function stepGallery(view, width, direction) {
    if (width < 768) {
      await view.evaluate(() => {
        if (!window.__galleryScroll) return;
        window.__galleryScroll.calls = [];
        window.__galleryScroll.samples = [];
        window.__galleryScroll.scrollEndAt = 0;
      });
      const before = await currentSlide(view);
      await cdpSwipe(view, { kind: "slow", fraction: 0.7, direction });
      await waitForScrollEnd(view);
      const after = await currentSlide(view);
      const probe = await view.evaluate(() => window.__galleryScroll);
      const startAt = probe?.touchStartAt || 0;
      const endAt = probe?.scrollEndAt || Number.POSITIVE_INFINITY;
      const during = (probe?.calls || []).filter((call) => call.at >= startAt && call.at <= endAt + 1);
      assert.equal(during.length, 0, `${width} swipe: scrollTo during swipe ${JSON.stringify(during)}`);
      const delta = after.index - before.index;
      assert.equal(delta, direction, `${width} swipe: ${before.label} -> ${after.label}`);
      assert.ok(Math.abs(after.scrollLeft - after.index * after.width) <= 3, `${width} swipe: settled at ${after.scrollLeft}`);
      if (direction > 0) {
        const maxLeft = Math.max(before.scrollLeft, ...(probe?.samples || []).map((sample) => sample.left), after.scrollLeft);
        assert.ok(maxLeft <= (before.index + 1) * before.width + 8, `${width} swipe: bounced or overshot to ${maxLeft}`);
      } else {
        const minLeft = Math.min(before.scrollLeft, ...(probe?.samples || []).map((sample) => sample.left), after.scrollLeft);
        assert.ok(minLeft >= (before.index - 1) * before.width - 8, `${width} swipe: bounced or overshot to ${minLeft}`);
      }
      return after;
    }
    const name = direction > 0 ? "Next photo" : "Previous photo";
    await view.getByRole("button", { name }).evaluate((button) => button.click());
    return currentSlide(view);
  }

  async function runGalleryStepSuite(width) {
    const ctx = await contextFor(width);
    await ctx.addCookies(await session.cookies());
    const view = await ctx.newPage();
    view.setDefaultTimeout(20_000);
    await view.goto(`${base}/looks/${look.id}`, { waitUntil: "domcontentloaded" });
    await clientReady(view);
    await galleryReady(view);
    await slideShows(view, "Photo 1 of 4");
    const pinsOnCover = await slide1PinCount(view, 4);
    assert.ok(pinsOnCover > 0, `slide 1 pins mounted at ${width}`);
    await watchSlideLoading(view);
    if (width < 768) {
      await instrumentTrack(view);
      await assertPhoneCounterLayer(view, 4, 0, `${width} photo 1`);
    }
    await assertSlideLoadingStable(view, `${width} photo 1`);

    for (const photo of [2, 3, 4]) {
      await stepGallery(view, width, 1);
      await slideShows(view, `Photo ${photo} of 4`);
      assert.equal(await slide1PinCount(view, 4), pinsOnCover, `slide 1 pins stay mounted at ${width} on photo ${photo}`);
      await assertSlideLoadingStable(view, `${width} forward photo ${photo}`);
      if (width < 768) await assertPhoneCounterLayer(view, 4, photo - 1, `${width} photo ${photo}`);
    }
    for (const photo of [3, 2, 1]) {
      await stepGallery(view, width, -1);
      await slideShows(view, `Photo ${photo} of 4`);
      assert.equal(await slide1PinCount(view, 4), pinsOnCover, `slide 1 pins stay mounted at ${width} returning to photo ${photo}`);
      await assertSlideLoadingStable(view, `${width} back photo ${photo}`);
      if (width < 768) await assertPhoneCounterLayer(view, 4, photo - 1, `${width} back photo ${photo}`);
    }
    assert.ok(await slide1PinCount(view, 4) > 0, `slide 1 pins remounted after return at ${width}`);
    await ctx.close();
  }

  for (const width of widths) await runGalleryStepSuite(width);

  const desktop = await contextFor(1440);
  await desktop.addCookies(await session.cookies());
  const desktopPage = await desktop.newPage();
  desktopPage.setDefaultTimeout(20_000);
  await desktopPage.goto(`${base}/looks/${lookSix.id}`, { waitUntil: "domcontentloaded" });
  await clientReady(desktopPage);
  await galleryReady(desktopPage);
  await slideShows(desktopPage, "Photo 1 of 6");
  await desktopPage.getByRole("button", { name: "Next photo" }).evaluate((button) => button.click());
  await slideShows(desktopPage, "Photo 2 of 6");
  await desktopPage.getByRole("button", { name: "Next photo" }).evaluate((button) => button.click());
  await slideShows(desktopPage, "Photo 3 of 6");
  await desktopPage.getByRole("button", { name: "Previous photo" }).evaluate((button) => button.click());
  await slideShows(desktopPage, "Photo 2 of 6");
  await desktopPage.getByRole("button", { name: /View photo 5 of 6/ }).evaluate((button) => button.click());
  await slideShows(desktopPage, "Photo 5 of 6");
  await desktopPage.locator(".look-gallery").focus();
  await desktopPage.keyboard.press("ArrowRight");
  await slideShows(desktopPage, "Photo 6 of 6");
  await desktopPage.keyboard.press("ArrowLeft");
  await slideShows(desktopPage, "Photo 5 of 6");
  await desktopPage.getByRole("button", { name: /View photo 4 of 6/ }).click();
  await slideShows(desktopPage, "Photo 4 of 6");
  await desktopPage.locator(".wide-panel").getByText("Coat", { exact: true }).first().click();
  await slideShows(desktopPage, "Photo 1 of 6");
  await desktop.close();

  const safari = await webkit.launch({ headless: true });
  const safariPhone = await safari.newContext({
    ...devices["iPhone 13"],
    viewport: { width: 390, height: 844 },
    locale: "en-GB",
  });
  await safariPhone.addCookies([
    { name: "lt_consent", value: "denied", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  await safariPhone.addCookies(await session.cookies());
  const safariLook = await safariPhone.newPage();
  safariLook.setDefaultTimeout(20_000);
  await safariLook.goto(`${base}/looks/${look.id}`, { waitUntil: "domcontentloaded" });
  await galleryReady(safariLook);
  await slideShows(safariLook, "Photo 1 of 4");
  await assertFraming(safariLook, "webkit look 4");
  await safariLook.goto(previewFourUrl, { waitUntil: "domcontentloaded" });
  await galleryReady(safariLook);
  await slideShows(safariLook, "Photo 1 of 4");
  await assertFraming(safariLook, "webkit preview 4");
  await safariLook.getByRole("button", { name: /Coat/ }).first().click();
  await slideShows(safariLook, "Photo 1 of 4");
  await safariLook.goto(`${base}/looks/${lookSix.id}`, { waitUntil: "domcontentloaded" });
  await galleryReady(safariLook);
  await slideShows(safariLook, "Photo 1 of 6");
  await assertFraming(safariLook, "webkit look 6");
  await safariLook.goto(previewSixUrl, { waitUntil: "domcontentloaded" });
  await galleryReady(safariLook);
  await slideShows(safariLook, "Photo 1 of 6");
  await assertFraming(safariLook, "webkit preview 6");

  // Multi-photo layering: the gallery (not the stage, which also holds the bar)
  // is its own stacking context below the on-photo controls; the slide image is
  // not promoted separately from its slide, so the photo and its pins composite
  // together; pins and the phone bar get their own layer; and on short phones
  // the cover keeps the 3:4 frame of the detail slides.
  async function layeringState(view) {
    return view.evaluate(() => {
      const gallery = document.querySelector(".look-plate .look-gallery");
      const bar = document.querySelector(".look-plate-bar");
      const gs = gallery ? getComputedStyle(gallery) : null;
      const bs = bar ? getComputedStyle(bar) : null;
      const hit = (el) => {
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) return "hidden";
        const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return top && (el === top || el.contains(top)) ? "ok" : "covered";
      };
      const controls = [...document.querySelectorAll(".look-plate-bar button, .look-plate-bar a")]
        .filter((el) => getComputedStyle(el).visibility !== "hidden")
        .map((el) => `${el.getAttribute("aria-label") || "control"}:${hit(el)}`);
      const pinEls = [...document.querySelectorAll('.look-gallery-slide[aria-label^="Photo 1 of"] .tag-pin')];
      const canvas = document.querySelector(".look-gallery-slide .look-plate-canvas");
      const slides = [...document.querySelectorAll(".look-gallery-slide")];
      const img = document.querySelector(".look-gallery-slide img");
      const slide = document.querySelector(".look-gallery-slide");
      const counter = document.querySelector(".look-gallery-phone");
      const rect = (el) => (el ? el.getBoundingClientRect() : null);
      const c = rect(canvas);
      const k = rect(counter);
      return {
        galleryIsolated: Boolean(gs && gs.isolation === "isolate" && gs.zIndex !== "auto"),
        galleryZ: gs?.zIndex ?? "missing",
        galleryContainsBar: Boolean(gallery && bar && gallery.contains(bar)),
        barZ: bs?.zIndex ?? "missing",
        barTransform: bs?.transform ?? "missing",
        controls,
        pins: pinEls.map(hit),
        pinWillChange: pinEls.map((p) => getComputedStyle(p).willChange),
        pinTransforms: pinEls.map((p) => getComputedStyle(p).transform),
        pinZ: pinEls.map((p) => getComputedStyle(p).zIndex),
        imgTransform: img ? getComputedStyle(img).transform : "missing",
        slideTransform: slide ? getComputedStyle(slide).transform : "missing",
        canvasRatio: c ? c.height / c.width : 0,
        slideHeights: slides.map((sl) => Math.round(sl.getBoundingClientRect().height)),
        counterBottom: k ? Math.round(k.bottom) : -1,
        canvasBottom: c ? Math.round(c.bottom) : -1,
      };
    });
  }

  for (const height of [844, 664, 600]) {
    await safariLook.setViewportSize({ width: 390, height });
    await safariLook.goto(`${base}/looks/${look.id}`, { waitUntil: "domcontentloaded" });
    await galleryReady(safariLook);
    await slideShows(safariLook, "Photo 1 of 4");
    const state = await layeringState(safariLook);
    const label = `webkit layering 390x${height}`;
    assert.ok(state.galleryIsolated, `${label}: gallery must be its own stacking context (z ${state.galleryZ})`);
    assert.equal(state.galleryContainsBar, false, `${label}: the isolated gallery must not contain the controls`);
    assert.ok(Number(state.barZ) > Number(state.galleryZ), `${label}: controls (${state.barZ}) must stack above the gallery (${state.galleryZ})`);
    assert.notEqual(state.barTransform, "none", `${label}: phone controls bar should have its own composited layer`);
    assert.equal(state.imgTransform, "none", `${label}: slide image must not be promoted separately (${state.imgTransform})`);
    assert.notEqual(state.slideTransform, "none", `${label}: slide keeps the #333 layer promotion`);
    assert.ok(state.controls.length >= 3, `${label}: expected Back, Share, Save, got ${state.controls.join(",")}`);
    assert.ok(state.controls.every((c) => c.endsWith(":ok")), `${label}: controls hidden behind the carousel: ${state.controls.join(",")}`);
    assert.ok(state.pins.length > 0, `${label}: cover pins missing`);
    assert.ok(state.pins.every((p) => p === "ok"), `${label}: cover pins hidden: ${state.pins.join(",")}`);
    assert.ok(state.pinWillChange.every((w) => w.includes("transform")), `${label}: pins should have their own layer`);
    assert.ok(state.pinZ.every((z) => z === "40"), `${label}: pin z-index changed: ${state.pinZ.join(",")}`);
    assert.ok(state.pinTransforms.every((t) => t !== "none"), `${label}: pin centering transform lost`);
    assert.ok(Math.abs(state.canvasRatio - 4 / 3) < 0.03, `${label}: cover frame ratio ${state.canvasRatio}`);
    assert.ok(state.slideHeights.every((h) => Math.abs(h - state.slideHeights[0]) <= 1), `${label}: slide heights differ ${state.slideHeights.join(",")}`);
    assert.ok(state.counterBottom <= state.canvasBottom + 1, `${label}: counter (${state.counterBottom}) hangs below the cover (${state.canvasBottom})`);
  }
  console.log("multi-photo layering ok");
  await safariPhone.close();

  const safariDesktop = await safari.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "en-GB",
  });
  await safariDesktop.addCookies([
    { name: "lt_consent", value: "denied", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  await safariDesktop.addCookies(await session.cookies());
  const safariWide = await safariDesktop.newPage();
  safariWide.setDefaultTimeout(20_000);
  await safariWide.goto(`${base}/looks/${look.id}`, { waitUntil: "domcontentloaded" });
  await galleryReady(safariWide);
  await safariWide.locator(".look-gallery").waitFor();
  await safariWide.getByRole("button", { name: "Next photo" }).evaluate((button) => button.click());
  await slideShows(safariWide, "Photo 2 of 4");
  await safariWide.getByRole("button", { name: /View photo 4 of 4/ }).evaluate((button) => button.click());
  await slideShows(safariWide, "Photo 4 of 4");
  await safariWide.locator(".look-gallery").focus();
  await safariWide.keyboard.press("ArrowLeft");
  await slideShows(safariWide, "Photo 3 of 4");
  await safariWide.locator(".wide-panel").getByText("Coat", { exact: true }).first().click();
  await slideShows(safariWide, "Photo 1 of 4");
  await safariDesktop.close();
  await safari.close();

  const singleAgain = await contextFor(390);
  const singleAgainPage = await singleAgain.newPage();
  await singleAgainPage.goto(`${base}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
  await singleAgainPage.locator(".look-plate-canvas, .wide-plate-canvas").first().waitFor();
  assert.equal(await singleAgainPage.locator(".look-gallery").count(), 0);
  await assertFraming(singleAgainPage, "single-photo phone").catch(async () => {
    const ratio = await singleAgainPage.evaluate(() => {
      const plate = document.querySelector(".look-plate-canvas, .look-plate img");
      if (!(plate instanceof HTMLElement)) return 0;
      const rect = plate.getBoundingClientRect();
      return rect.height / rect.width;
    });
    assert.ok(Math.abs(ratio - 4 / 3) < 0.12, `single-photo framing ${ratio}`);
  });
  await singleAgain.close();
  await session.close();
  console.log("multi-photo e2e ok");
} finally {
  await browser?.close();
  await vite.close();
}
