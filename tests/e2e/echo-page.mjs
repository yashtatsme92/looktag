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

/**
 * Phone scroll regression: /echo/$lookId sits in AppShell flush (overflow: hidden)
 * and the phone .native-screen is fixed, so #native-main must scroll on its own.
 */
async function phoneScroll(label, width, height, input) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
  });
  await prime(context);
  // Consent already declined, so the banner dock does not cover the lower part of the page.
  await context.addCookies([
    { name: "lt_consent", value: "denied", url: origin },
    { name: "lt_consent_basis", value: "explicit", url: origin },
    { name: "lt_consent_v", value: "1", url: origin },
  ]);
  const page = await context.newPage();
  await page.goto(`${origin}${ECHO}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator("[data-echo-page]").waitFor({ timeout: 20_000 });
  await page.locator(".echo-page-tile").first().waitFor({ timeout: 20_000 });
  await page.waitForTimeout(500);
  const metrics = () =>
    page.evaluate(() => {
      const main = document.getElementById("native-main");
      const tab = document.querySelector(".tab-bar")?.getBoundingClientRect();
      return {
        chrome: document.documentElement.dataset.chrome,
        scrollTop: main.scrollTop,
        max: main.scrollHeight - main.clientHeight,
        mainBottom: main.getBoundingClientRect().bottom,
        tabTop: tab && tab.height > 0 ? tab.top : null,
        hOverflow:
          main.scrollWidth > main.clientWidth + 1 ||
          document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
  const start = await metrics();
  record(`${label}.scrollable`, start.max > 0, `scroll range ${start.max}px, chrome ${start.chrome}`);

  if (input === "touch") {
    const cdp = await context.newCDPSession(page);
    const x = Math.round(width / 2);
    const mainBox = await page.locator("#native-main").boundingBox();
    const y0 = Math.round(mainBox.y + mainBox.height * 0.75);
    for (let swipe = 0; swipe < 12; swipe += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
      for (let k = 1; k <= 8; k += 1) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y0 - k * Math.round(mainBox.height * 0.07) }],
        });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(200);
    }
  } else {
    await page.mouse.move(width / 2, height / 2);
    for (let i = 0; i < 12; i += 1) {
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(60);
    }
  }
  await page
    .waitForFunction(
      () => {
        const main = document.getElementById("native-main");
        return main.scrollTop >= main.scrollHeight - main.clientHeight - 2;
      },
      null,
      { timeout: 5_000 },
    )
    .catch(() => undefined);
  const end = await metrics();
  record(`${label}.${input}-scrolls`, end.scrollTop > 0, `#native-main scrollTop ${end.scrollTop}`);
  record(
    `${label}.reaches-bottom`,
    end.max > 0 && end.scrollTop >= end.max - 2,
    `scrollTop ${end.scrollTop} of ${end.max}`,
  );
  record(
    `${label}.clears-tab-bar`,
    end.tabTop === null || end.mainBottom <= end.tabTop + 1,
    `main bottom ${Math.round(end.mainBottom)}, tab top ${end.tabTop === null ? "n/a" : Math.round(end.tabTop)}`,
  );
  record(`${label}.no-horizontal-overflow`, !end.hOverflow);
  await context.close();
}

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
  await phoneScroll("phone-scroll.390x844", 390, 844, "wheel");
  await phoneScroll("phone-scroll.390x844", 390, 844, "touch");
  await phoneScroll("phone-scroll.375x667", 375, 667, "wheel");
  await phoneScroll("phone-scroll.375x667", 375, 667, "touch");
} finally {
  await browser.close();
}

if (failed) process.exit(1);
