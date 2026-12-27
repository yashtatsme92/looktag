#!/usr/bin/env node
/**
 * Create Step 1 is multi-select (up to 6). There is no Import from Instagram entry.
 * Also checks the unavailable profile preview. Pass the dev origin as argv[2].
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
      if (sessionStorage.getItem("e2e-keep-draft") !== "1") {
        sessionStorage.removeItem("looktag-create-draft-v1");
      }
      sessionStorage.setItem(
        "looktag-create-ig-v1",
        JSON.stringify({ active: true, stage: "caption", suggestions: [], links: [], dismissed: [] }),
      );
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

async function openCreate(page) {
  await page.evaluate(() => sessionStorage.removeItem("e2e-keep-draft")).catch(() => undefined);
  page.on("pageerror", (error) => console.error("PAGEERROR", error.message));
  await page.goto(`${origin}/create`, { waitUntil: "domcontentloaded" });
  const decline = page.locator("[data-consent-banner] button").filter({ hasText: /^(Decline|Opt out)$/ });
  if (await decline.count()) await decline.first().click().catch(() => undefined);
  await page.getByRole("heading", { name: "Create" }).waitFor({ timeout: 45_000 });
  await page.evaluate(() => sessionStorage.setItem("e2e-keep-draft", "1"));
}

function library(page) {
  return page.locator('input[data-picker="library"]');
}

async function assertEntry(page, tag) {
  const body = await page.locator("body").innerText();
  record(`${tag} no import button`, (await page.getByRole("button", { name: "Import from Instagram" }).count()) === 0);
  record(`${tag} no or divider`, !/\bor\b/.test(body) || (await page.locator(".create-ig-or").count()) === 0);
  record(`${tag} no helper copy`, !body.includes("Pick up to 6 photos you saved"));
  record(`${tag} no caption step`, (await page.getByRole("heading", { name: "From Instagram" }).count()) === 0);
  const input = library(page);
  record(
    `${tag} step 1 library is multi-select`,
    (await input.count()) === 1 &&
      (await input.getAttribute("multiple")) !== null &&
      (await input.getAttribute("accept")) === "image/jpeg,image/png,image/webp,image/gif",
  );
  record(`${tag} one filled primary`, (await page.locator(".create-btn-primary").count()) === 1);
  const replace = page.locator('input[data-picker="replace"]');
  record(`${tag} replace input stays single`, (await replace.count()) === 1 && (await replace.getAttribute("multiple")) === null);
}

async function runWidth(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: "en-GB",
    deviceScaleFactor: 1,
    hasTouch: width < 500,
    isMobile: width < 500,
  });
  await prep(context);
  if (width < 500) {
    await context.addInitScript(() => {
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
  }
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(60_000);
  const tag = String(width);

  await openCreate(page);
  await assertEntry(page, tag);
  record(`${tag} stale ig session is cleared`, (await page.evaluate(() => sessionStorage.getItem("looktag-create-ig-v1"))) === null);

  await library(page).setInputFiles(photos[0]);
  await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 25_000 });
  if (width === 390) {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: "Replace photo" }).click(),
    ]);
    const multiple = await chooser.element().evaluate((el) => el instanceof HTMLInputElement && el.multiple);
    record("replace photo stays single-select", multiple === false);
    await chooser.setFiles(photos[1]);
    await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 25_000 });
  }
  await page.locator(".crop-skip").click();
  await page.locator(".look-studio[data-step='pins']").waitFor();
  record(`${tag} one file skips caption`, (await page.getByRole("heading", { name: "From Instagram" }).count()) === 0);
  record(`${tag} one file has no chips`, (await page.getByRole("group", { name: "From caption" }).count()) === 0);
  await page.getByRole("button", { name: "Done" }).click();
  await page.locator(".photo-strip").waitFor();
  record(`${tag} one file has no extra slides`, (await page.getByRole("button", { name: "Photo 2" }).count()) === 0);
  record(`${tag} one file shows cover`, (await page.locator('.photo-strip [aria-label="Cover"]').count()) === 1);

  await openCreate(page);
  await library(page).setInputFiles(photos.slice(0, 3));
  await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 40_000 });
  await page.locator(".crop-skip").click();
  await page.locator(".look-studio[data-step='pins']").waitFor();
  const coverSrc = await page.locator(".create-plate-canvas img").first().getAttribute("src");
  record(`${tag} three files skip caption`, (await page.locator(".look-studio[data-step='caption']").count()) === 0);
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByText("3 of 6").waitFor({ timeout: 20_000 });
  const labels = await page.locator(".photo-strip [aria-label]").evaluateAll((els) =>
    els.map((el) => el.getAttribute("aria-label")),
  );
  record(`${tag} strip order is cover then slides`, labels[0] === "Cover" && labels.includes("Photo 2") && labels.includes("Photo 3"));
  const coverNow = await page.locator(".photo-strip-tile.is-cover img").getAttribute("src");
  record(`${tag} first photo stays the cover`, Boolean(coverSrc) && coverNow === coverSrc);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".look-studio[data-step='pins']").waitFor({ timeout: 20_000 });
  record(`${tag} reload has no caption step`, (await page.getByRole("heading", { name: "From Instagram" }).count()) === 0);
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByText("3 of 6").waitFor({ timeout: 20_000 });
  record(`${tag} reload keeps slides`, (await page.getByRole("button", { name: "Photo 3" }).count()) === 1);

  await openCreate(page);
  await library(page).setInputFiles(photos);
  await page.getByText("A look can have 6 photos.").waitFor({ timeout: 15_000 });
  record(`${tag} more than 6 shows the toast`, true);
  await page.locator(".crop-skip:not([disabled])").waitFor({ timeout: 60_000 });
  await page.locator(".crop-skip").click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByText("6 of 6").waitFor({ timeout: 40_000 });
  record(`${tag} first 6 are kept`, (await page.locator(".photo-strip-tile").count()) === 6);

  await context.close();
}

const browser = await chromium.launch({ headless: true });
try {
  await runWidth(browser, 390, 844);
  await runWidth(browser, 1280, 800);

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
    await context.close();
  }
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await browser.close();
}

if (failed) process.exit(1);
console.log("ig-import e2e passed");
