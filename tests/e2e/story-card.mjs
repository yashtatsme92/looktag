#!/usr/bin/env node
/**
 * Story cards: PNG endpoints are 1080×1920, and Share exposes Story card.
 * Pass the dev origin as argv[2] or BASE_URL. Does not start or kill a server.
 */
import { chromium } from "playwright";
import sharp from "sharp";
import { resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const LOOK = "/looks/seed-sunday-coat";
let failed = false;

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function pngSize(path) {
  const response = await fetch(`${origin}${path}`);
  const buf = Buffer.from(await response.arrayBuffer());
  const meta = buf.length > 24 ? await sharp(buf).metadata().catch(() => null) : null;
  return { status: response.status, type: response.headers.get("content-type"), cache: response.headers.get("cache-control"), robots: response.headers.get("x-robots-tag"), etag: response.headers.get("etag"), meta, bytes: buf.length };
}

async function endpoints() {
  const look = await pngSize("/story/look/seed-sunday-coat.png");
  record(
    "look-png",
    look.status === 200 && look.type === "image/png" && look.meta?.width === 1080 && look.meta?.height === 1920 && /max-age=300/.test(look.cache || "") && look.robots === "noindex" && Boolean(look.etag),
    `status=${look.status} ${look.meta?.width}x${look.meta?.height} cache=${look.cache}`,
  );
  const missing = await fetch(`${origin}/story/look/seed-sunday-coat`);
  record("look-suffix", missing.status === 404, `status=${missing.status}`);

  const pageRes = await fetch(`${origin}${LOOK}`);
  const html = await pageRes.text();
  const handle = html.match(/\/(maya-chen|seed-maya-chen)/)?.[1] ?? "maya-chen";
  const creator = await pngSize(`/story/creator/${handle}.png`);
  record(
    "creator-png",
    creator.status === 200 && creator.meta?.width === 1080 && creator.meta?.height === 1920,
    `handle=${handle} status=${creator.status} ${creator.meta?.width}x${creator.meta?.height}`,
  );
  if (look.etag) {
    const again = await fetch(`${origin}/story/look/seed-sunday-coat.png`, { headers: { "if-none-match": look.etag } });
    record("look-304", again.status === 304, `status=${again.status}`);
  }
  return handle;
}

async function ui(handle) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", { configurable: true, get() { return undefined; } });
      Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, get() { return undefined; } });
    });
    const page = await context.newPage();
    await page.goto(`${origin}${LOOK}`, { waitUntil: "networkidle", timeout: 30_000 });
    await page.getByRole("button", { name: "Share" }).click();
    const sheet = page.locator("[data-share-sheet]");
    await sheet.waitFor({ timeout: 8_000 });
    const row = (await sheet.getByRole("button", { name: "Story card" }).count()) > 0;
    record("sheet-story-row", row);
    await sheet.getByRole("button", { name: "Story card" }).click();
    const preview = sheet.locator("[data-story-preview]");
    await preview.waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => {
      const img = document.querySelector("[data-story-preview]");
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 20_000 });
    const natural = await preview.evaluate((img) => img.naturalWidth);
    record("preview-image", natural === 1080, `naturalWidth=${natural}`);
    await sheet.getByRole("button", { name: "Copy link" }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
    record("copy-link", clip.includes("thelooktag.com/"), `clip=${clip}`);

    await page.goto(`${origin}/${handle}`, { waitUntil: "networkidle", timeout: 30_000 });
    const share = (await page.getByRole("button", { name: "Share" }).count()) > 0;
    const story = (await page.getByRole("button", { name: "Story card" }).count()) > 0;
    record("profile-actions", share && story, `share=${share} story=${story}`);
    await context.close();
  } finally {
    await browser.close();
  }
}

try {
  const handle = await endpoints();
  await ui(handle);
} catch (error) {
  record("run", false, error instanceof Error ? error.message : String(error));
}

if (failed) process.exit(1);
