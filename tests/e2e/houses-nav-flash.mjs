#!/usr/bin/env node
/**
 * Houses nav must not flash on a slow settings load.
 *
 * Production keeps Houses off (`labelsEnabled: false`). SSR HTML carries
 * `data-houses="off"` so the desktop header and phone tab bar hide Houses
 * before first paint, even when `getAppSettings` is delayed.
 *
 *   BASE_URL=http://127.0.0.1:8080 npm run test:e2e:houses-nav
 */
import { chromium } from "playwright";
import { toJSON } from "seroval";
import {
  BOOT_SKIP_KEY,
  fillAdminLogin,
  resolveAdminCredentials,
  resolveOrigin,
} from "./helpers.mjs";

const origin = resolveOrigin();
const GET_SETTINGS_DELAY_MS = 5_000;
const SAMPLE_MS = 250;
const SAMPLE_WINDOW_MS = 8_000;
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 834, height: 1112 },
  { width: 1280, height: 800 },
];

const SAVE_SETTINGS_FN = Buffer.from(
  JSON.stringify({
    file: "/src/lib/settings/api.ts?tss-serverfn-split",
    export: "saveAppSettings_createServerFn_handler",
  }),
).toString("base64url");

const results = [];

function log(status, name, detail) {
  const label = status === "pass" ? "ok" : "FAIL";
  console.log(`${label}  ${name}${detail ? ` - ${detail}` : ""}`);
}

function check(name, ok, detail = "") {
  results.push({ name, status: ok ? "pass" : "fail", detail });
  log(ok ? "pass" : "fail", name, detail);
}

function decodeServerFn(url) {
  try {
    const id = new URL(url).pathname.split("/_serverFn/")[1];
    if (!id) return url;
    return `${url} ${Buffer.from(decodeURIComponent(id), "base64url").toString("utf8")}`;
  } catch {
    return url;
  }
}

async function setHouses(page, enabled) {
  await fillAdminLogin(page, origin);
  const body = JSON.stringify(toJSON({ data: { labelsEnabled: enabled }, context: {} }));
  const result = await page.evaluate(
    async ({ fn, body }) => {
      const res = await fetch(`/_serverFn/${fn}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-tsr-serverfn": "true" },
        body,
      });
      return { status: res.status, text: await res.text() };
    },
    { fn: SAVE_SETTINGS_FN, body },
  );
  if (result.status !== 200) {
    throw new Error(`save labelsEnabled=${enabled} failed ${result.status} ${result.text.slice(0, 180)}`);
  }
}

async function throttle(page) {
  const client = await page.context().newCDPSession(page);
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
    latency: 400,
  });
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

async function stubSettings(page) {
  await page.route("**/_serverFn/**", async (route) => {
    const decoded = decodeServerFn(route.request().url());
    if (!decoded.includes("getAppSettings")) {
      await route.continue();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, GET_SETTINGS_DELAY_MS));
    await route.continue();
  });
}

async function housesVisible(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      if (!(el instanceof Element)) return false;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const parent = el.closest(".web-header, .tab-bar, .web-nav");
      if (parent) {
        const parentStyle = getComputedStyle(parent);
        if (parentStyle.display === "none" || parentStyle.visibility === "hidden") return false;
      }
      return true;
    };
    const header = document.querySelector('.web-header .web-nav a[href="/houses"]');
    const tab = document.querySelector('.tab-bar a[href="/houses"]');
    return {
      header: visible(header),
      tab: visible(tab),
      dataHouses: document.documentElement.getAttribute("data-houses"),
    };
  });
}

async function loadGuest(browser, viewport, labelsEnabled) {
  const context = await browser.newContext({
    viewport,
    locale: "en-GB",
    isMobile: viewport.width < 768,
    hasTouch: viewport.width < 1024,
  });
  await context.addInitScript((bootKey) => {
    try {
      sessionStorage.setItem(bootKey, "done");
    } catch {
      /* ignore */
    }
    window.__housesFlash = [];
    const sample = () => {
      const visible = (el) => {
        if (!(el instanceof Element)) return false;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const chrome = el.closest(".web-header, .tab-bar");
        if (chrome) {
          const chromeStyle = getComputedStyle(chrome);
          if (chromeStyle.display === "none" || chromeStyle.visibility === "hidden") return false;
        }
        return true;
      };
      window.__housesFlash.push({
        t: performance.now(),
        header: visible(document.querySelector('.web-header .web-nav a[href="/houses"]')),
        tab: visible(document.querySelector('.tab-bar a[href="/houses"]')),
      });
    };
    sample();
    setInterval(sample, 250);
  }, BOOT_SKIP_KEY);
  const page = await context.newPage();
  await throttle(page);
  await stubSettings(page);
  const response = await page.goto(`${origin}/`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const html = response ? await response.text() : "";
  return { context, page, html };
}

async function sampleVisibility(page) {
  const samples = [];
  const started = Date.now();
  while (Date.now() - started < SAMPLE_WINDOW_MS) {
    const state = await housesVisible(page);
    samples.push({ t: Date.now() - started, ...state });
    await page.waitForTimeout(SAMPLE_MS);
  }
  const early = await page.evaluate(() => window.__housesFlash ?? []);
  return { samples, early };
}

function navVisible(sample, width) {
  if (width < 768) return Boolean(sample.tab);
  return Boolean(sample.header);
}

async function runCase(browser, labelsEnabled) {
  const tag = labelsEnabled ? "on" : "off";
  for (const viewport of VIEWPORTS) {
    const { context, page, html } = await loadGuest(browser, viewport, labelsEnabled);
    try {
      if (!labelsEnabled) {
        check(
          `ssr.data-houses.off.${viewport.width}`,
          /<html[^>]*\sdata-houses="off"/.test(html),
          html.match(/<html[^>]*>/)?.[0] ?? "missing html tag",
        );
      } else {
        check(
          `ssr.data-houses.on.${viewport.width}`,
          /<html[^>]*\sdata-houses="on"/.test(html),
          html.match(/<html[^>]*>/)?.[0] ?? "missing html tag",
        );
      }
      await page.waitForFunction(() => document.querySelector(".tab-bar, .web-nav"), null, {
        timeout: 30_000,
      });
      const { samples, early } = await sampleVisibility(page);
      const seen = [...early, ...samples];
      if (!labelsEnabled) {
        const flashed = seen.filter((sample) => navVisible(sample, viewport.width));
        check(
          `houses.hidden.${tag}.${viewport.width}`,
          flashed.length === 0,
          flashed.length ? JSON.stringify(flashed.slice(0, 4)) : `${seen.length} samples`,
        );
      } else {
        const afterNav = samples.filter((sample) => sample.t >= 0);
        const hidden = afterNav.filter((sample) => !navVisible(sample, viewport.width));
        check(
          `houses.visible.${tag}.${viewport.width}`,
          afterNav.length > 0 && hidden.length === 0,
          JSON.stringify({
            visible: afterNav.length - hidden.length,
            hidden: hidden.length,
            samples: afterNav.length,
          }),
        );
      }

      if (viewport.width < 768 && !labelsEnabled) {
        const cols = await page.locator(".tab-bar ul").evaluate((el) => getComputedStyle(el).gridTemplateColumns);
        const tracks = cols.split(" ").filter(Boolean).length;
        check(`tab-bar.reflow.${viewport.width}`, tracks === 3, cols);
      }
    } finally {
      await context.close();
    }
  }
}

const browser = await chromium.launch({ headless: true });
const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const adminPage = await adminContext.newPage();
await adminPage.addInitScript((bootKey) => {
  try {
    sessionStorage.setItem(bootKey, "done");
  } catch {
    /* ignore */
  }
}, BOOT_SKIP_KEY);

try {
  resolveAdminCredentials();
  await setHouses(adminPage, false);
  await runCase(browser, false);
  await setHouses(adminPage, true);
  await runCase(browser, true);
} catch (error) {
  check("houses.nav.flash", false, error instanceof Error ? error.message : String(error));
} finally {
  await setHouses(adminPage, true).catch(() => {});
  await adminContext.close();
  await browser.close();
}

const failed = results.filter((row) => row.status === "fail");
if (failed.length) {
  console.error(`houses-nav-flash: ${failed.length} failed`);
  process.exit(1);
}
console.log(`houses-nav-flash: ${results.length} passed`);
