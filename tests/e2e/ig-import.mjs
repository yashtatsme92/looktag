#!/usr/bin/env node
/**
 * Instagram import phase 1. Guest Create only — nothing is published.
 * Does not use port 8080. Pass the dev origin as argv[2].
 *
 * Covers the quiet entry action, a normal single-photo create (no caption step),
 * multi-select → crop → caption → pin chips, and the unavailable profile preview.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const origin = process.argv[2] ?? "http://127.0.0.1:8091";
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const shotDir = join(root, "docs/pr-previews/instagram-import");
const looks = join(root, "public/looks");
const photos = [
  "sunday-coat.webp",
  "city-cut.webp",
  "gallery-hour.webp",
  "casa-late-light.webp",
  "elena-carbon-suit.webp",
  "jonas-grey-briefing.webp",
  "amara-oat-cardigan-wide-denim.webp",
].map((name) => join(looks, name));

let failed = false;

const CAPTION = `Autumn layers in the city.

Coat: Toteme
Boots – Paris Texas
Bag: @cosstores

https://www.zalando.de/toteme-coat
https://www.instagram.com/p/abc123
#ootd use code SAVE20`;

mkdirSync(shotDir, { recursive: true });

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function prep(context) {
  await context.addInitScript(() => {
    try {
      localStorage.setItem("looktag-style-guide-v1", "done");
      localStorage.setItem("looktag-browse-coach-v1", "done");
      sessionStorage.setItem("looktag-boot-v1", "done");
      sessionStorage.removeItem("looktag-create-draft-v1");
      sessionStorage.removeItem("looktag-create-ig-v1");
    } catch {
      /* private mode */
    }
  });
  await context.addCookies([
    { name: "lt_consent", value: "granted", url: origin },
    { name: "lt_consent_basis", value: "explicit", url: origin },
    { name: "lt_consent_at", value: new Date().toISOString(), url: origin },
    { name: "lt_consent_v", value: "1", url: origin },
  ]);
}

async function shot(page, name) {
  await page.screenshot({ path: join(shotDir, name), fullPage: false });
}

async function openCreate(page) {
  page.on("pageerror", (error) => console.error("PAGEERROR", error.message));
  await page.goto(`${origin}/create`, { waitUntil: "domcontentloaded" });
  const decline = page.locator("[data-consent-banner] button").filter({ hasText: /^(Decline|Opt out)$/ });
  if (await decline.count()) {
    await decline.first().click().catch(() => undefined);
  }
  try {
    await page.getByRole("button", { name: "Import from Instagram" }).waitFor({ timeout: 45_000 });
  } catch (error) {
    const text = await page.locator("body").innerText().catch(() => "");
    console.error("CREATE BODY", text.slice(0, 800));
    throw error;
  }
}

const browser = await chromium.launch({ headless: true });
try {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en-GB",
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  await prep(phone);
  await phone.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      if (String(query).includes("pointer") && String(query).includes("coarse")) {
        return {
          matches: true,
          media: String(query),
          onchange: null,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() { return false; },
        };
      }
      return original(query);
    };
  });
  const page = await phone.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(60_000);

  await openCreate(page);
  const importBtn = page.getByRole("button", { name: "Import from Instagram" });
  const importClass = await importBtn.getAttribute("class");
  record("entry shows import action", (await importBtn.count()) === 1);
  record("import is not a filled primary", !String(importClass).includes("create-btn-primary"));
  record("one filled primary", (await page.locator(".create-btn-primary").count()) === 1);
  record("helper copy", (await page.getByText("Pick up to 6 photos you saved, then paste the caption.").count()) === 1);
  const multi = page.locator('input[type="file"][multiple]');
  record("hidden multi input", (await multi.count()) === 1 && (await multi.getAttribute("accept")) === "image/*");
  const library = page.locator('input[type="file"]:not([multiple]):not([capture])');
  record("library input stays single-select", (await library.count()) === 1 && (await library.getAttribute("multiple")) === null);
  await shot(page, "entry-390x844.png");

  await library.setInputFiles(photos[0]);
  await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 25_000 });
  await page.locator(".crop-skip").click();
  await page.locator(".look-studio[data-step='pins']").waitFor();
  record("normal create skips the caption step", (await page.getByRole("heading", { name: "From Instagram" }).count()) === 0);
  record("normal create has no caption chips", (await page.getByRole("group", { name: "From caption" }).count()) === 0);

  await openCreate(page);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    importBtn.click(),
  ]);
  await chooser.setFiles(photos.slice(0, 2));
  await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 25_000 });
  await page.locator(".crop-skip").click();
  await page.getByRole("heading", { name: "From Instagram" }).waitFor();
  record("import opens the caption step", (await page.locator(".look-studio[data-step='caption']").count()) === 1);
  await page.locator("#ig-caption").fill(CAPTION);
  await page.getByText(/pieces found/).waitFor();
  record("title chip is offered, not applied", (await page.getByRole("button", { name: /as title/ }).count()) === 1);
  await shot(page, "caption-390x844.png");
  await page.setViewportSize({ width: 834, height: 1194 });
  await shot(page, "caption-834x1194.png");
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, "caption-1280x800.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Continue to pin" }).click();
  await page.getByRole("group", { name: "From caption" }).waitFor();
  record("pin chips from the caption", (await page.locator(".ig-chip").count()) >= 2);
  const stored = await page.evaluate(() => sessionStorage.getItem("looktag-create-ig-v1") || "");
  const draft = await page.evaluate(() => sessionStorage.getItem("looktag-create-draft-v1") || "");
  record("suggestions are in sessionStorage", stored.includes("Toteme"));
  record("raw caption noise is not stored", !stored.includes("SAVE20") && !stored.includes("#ootd") && !stored.includes("instagram.com"));
  record("title and caption are not auto-applied", !draft.includes("SAVE20") && !/"title":"Autumn/.test(draft));
  await shot(page, "chips-390x844.png");
  await page.setViewportSize({ width: 834, height: 1194 });
  await shot(page, "chips-834x1194.png");
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, "chips-1280x800.png");
  await page.setViewportSize({ width: 390, height: 844 });
  const chip = page.locator(".ig-chip").filter({ hasText: "Toteme" }).first();
  const main = chip.locator(".ig-chip-main");
  await main.click();
  record("chip arms", (await main.getAttribute("aria-pressed")) === "true");
  await main.press("Enter");
  await page.getByRole("dialog", { name: "Edit piece" }).waitFor();
  record("enter places a prefilled pin", (await page.getByRole("textbox", { name: "Piece" }).inputValue()) === "Coat");
  record("brand fills an empty retailer", /Toteme/i.test(await page.getByRole("textbox", { name: "Retailer" }).inputValue()));
  record("chip leaves the row", (await page.locator(".ig-chip").filter({ hasText: "Toteme" }).count()) === 0);

  await openCreate(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const [tooMany] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Import from Instagram" }).click(),
  ]);
  await tooMany.setFiles(photos);
  await page.getByText("A look can have 6 photos.").waitFor({ timeout: 10_000 });
  record("more than 6 photos keeps the existing toast", true);
  await phone.close();

  for (const [width, height] of [[834, 1194], [1280, 800]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: "en-GB" });
    await prep(context);
    const wide = await context.newPage();
    await openCreate(wide);
    record(`entry at ${width}`, (await wide.getByRole("button", { name: "Import from Instagram" }).count()) === 1);
    record(`still one primary at ${width}`, (await wide.locator(".create-btn-primary").count()) === 1);
    await shot(wide, `entry-${width}x${height}.png`);
    await context.close();
  }

  for (const [width, height] of [[390, 844], [834, 1194], [1280, 800]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: "en-GB" });
    await prep(context);
    const preview = await context.newPage();
    const response = await preview.goto(`${origin}/preview/profile/not-a-token`, { waitUntil: "domcontentloaded" });
    const headers = response?.headers() ?? {};
    await preview.getByRole("heading", { name: "This look is unavailable" }).waitFor({ timeout: 20_000 });
    record(`unavailable at ${width}`, (await preview.getByText("This link is no longer available.").count()) === 1);
    if (width === 390) {
      record("preview no-store", /no-store/i.test(headers["cache-control"] ?? ""));
      record("preview no-referrer", /no-referrer/i.test(headers["referrer-policy"] ?? ""));
      record("preview noindex", /noindex/i.test(headers["x-robots-tag"] ?? ""));
      const body = await preview.locator("body").innerText();
      record("unavailable has no price or followers", !/[€$£₹]|follower/i.test(body));
    }
    await shot(preview, `unavailable-${width}x${height}.png`);
    await context.close();
  }
} catch (error) {
  failed = true;
  console.error(error);
  try {
    const pages = browser.contexts().flatMap((context) => context.pages());
    if (pages[0]) await pages[0].screenshot({ path: join(shotDir, "e2e-failure.png") });
  } catch {
    /* best effort */
  }
} finally {
  await browser.close();
}

if (failed) process.exit(1);
console.log("ig-import e2e passed");
