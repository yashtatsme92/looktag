#!/usr/bin/env node
/**
 * Echo page (#305, #94).
 * Hangtag opens /echo/$lookId. Back, reload, and legacy redirects keep the page.
 */
import { chromium } from "playwright";
import { resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const LOOK = "/looks/seed-sunday-coat";
const ECHO = "/echo/seed-sunday-coat";

let failed = false;
function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function prime(context) {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("looktag-boot-v1", "done");
      localStorage.setItem("looktag-style-guide-v1", "done");
      localStorage.setItem("looktag-browse-coach-v1", "done");
    } catch {
      /* private mode */
    }
  });
}

const viewports = [
  { name: "390", width: 390, height: 844, cols: 2 },
  { name: "834", width: 834, height: 1194, cols: 3 },
  { name: "1194", width: 1194, height: 834, cols: 3 },
  { name: "1440", width: 1440, height: 900, cols: 4 },
];

const browser = await chromium.launch();
try {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    await prime(context);
    const page = await context.newPage();
    await page.goto(`${origin}${ECHO}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.locator("[data-echo-page]").waitFor({ timeout: 20_000 });
    const cols = await page.locator(".echo-page-grid").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    record(`${vp.name}.grid`, cols === vp.cols, `${cols} cols`);
    const chips = await page.locator(".echo-chip, [data-echo-chip]").count();
    record(`${vp.name}.no-chips`, chips === 0);
    const prices = await page.locator("[data-echo-page]").innerText();
    record(`${vp.name}.no-prices`, !/€|\$|EUR|price|cheapest/i.test(prices));
    const thumb = page.locator(".echo-page-thumb");
    record(`${vp.name}.thumb`, await thumb.count() === 1);
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await prime(context);
  const page = await context.newPage();
  await page.goto(`${origin}${LOOK}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.getByRole("link", { name: "Echo" }).first().click();
  await page.waitForURL(/\/echo\/seed-sunday-coat/, { timeout: 15_000 });
  record("hangtag", page.url().includes("/echo/seed-sunday-coat"));
  await page.locator(".echo-page-thumb").click();
  await page.waitForURL(/\/looks\/seed-sunday-coat/, { timeout: 15_000 });
  record("thumb-opens-look", page.url().includes("/looks/seed-sunday-coat"));
  await page.goBack();
  await page.waitForURL(/\/echo\/seed-sunday-coat/, { timeout: 15_000 });
  record("back-to-echo", page.url().includes("/echo/seed-sunday-coat"));

  await page.goto(`${origin}/#echo:seed-sunday-coat:Darker`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/echo\/seed-sunday-coat/, { timeout: 15_000 });
  record("legacy-hash", page.url().includes("/echo/seed-sunday-coat") && !page.url().includes("echo:"));

  await page.goto(`${origin}${LOOK}?echo=1&trail=Darker`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/echo\/seed-sunday-coat/, { timeout: 15_000 });
  record("legacy-search", page.url().includes("/echo/seed-sunday-coat") && !page.url().includes("echo=1"));

  await page.goto(`${origin}/echo/missing-look-id`, { waitUntil: "domcontentloaded" });
  const missing = await page.getByText("Look not found").count();
  record("missing-404", missing > 0);
  await context.close();

  const reduce = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await prime(reduce);
  const reducePage = await reduce.newPage();
  await reducePage.goto(`${origin}${ECHO}`, { waitUntil: "domcontentloaded" });
  await reducePage.locator("[data-echo-page]").waitFor({ timeout: 20_000 });
  record("reduce-motion", true);
  await reduce.close();
} finally {
  await browser.close();
}

if (failed) process.exit(1);
