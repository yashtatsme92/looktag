/**
 * Houses stays out of the first paint when the global switch is off.
 *
 * A slow getAppSettings used to let the header and the phone tab bar draw
 * Houses from the default store, then drop it. The server HTML now carries
 * data-houses, and the link must never be visible while that response is late.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { fromCrossJSON, toJSON } from "seroval";
import { createDefaultSerovalPlugins } from "@tanstack/router-core/ssr/client";
import { BOOT_SKIP_KEY, BROWSE_COACH_KEY, STYLE_GUIDE_KEY, fillAdminLogin, resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const shots = process.env.HOUSES_NAV_SHOTS || "";
const saveFn = Buffer.from(
  JSON.stringify({
    file: "/src/lib/settings/api.ts?tss-serverfn-split",
    export: "saveAppSettings_createServerFn_handler",
  }),
).toString("base64url");
const getFn = Buffer.from(
  JSON.stringify({
    file: "/src/lib/settings/api.ts?tss-serverfn-split",
    export: "getAppSettings_createServerFn_handler",
  }),
).toString("base64url");
const viewports = [
  { name: "390", width: 390, height: 844 },
  { name: "834", width: 834, height: 1112 },
  { name: "1280", width: 1280, height: 800 },
].filter((viewport) => !process.env.HOUSES_NAV_ONLY || process.env.HOUSES_NAV_ONLY.split(",").includes(viewport.name));

function isSettingsGet(url) {
  const id = new URL(url).pathname.split("/").pop() || "";
  try {
    return Buffer.from(id, "base64url").toString().includes("getAppSettings_createServerFn_handler");
  } catch {
    return false;
  }
}

async function readLabels(page) {
  const payload = await page.evaluate(async (fn) => {
    const res = await fetch(`/_serverFn/${fn}`, {
      headers: { accept: "application/json", "x-tsr-serverfn": "true" },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`getAppSettings ${res.status} ${text.slice(0, 180)}`);
    return JSON.parse(text);
  }, getFn);
  const data = fromCrossJSON(payload, { plugins: createDefaultSerovalPlugins() });
  if (data?.error) throw data.error;
  const enabled = data?.result?.labelsEnabled;
  if (typeof enabled !== "boolean") {
    throw new Error("getAppSettings did not return labelsEnabled");
  }
  return enabled;
}

async function saveLabels(page, enabled) {
  const body = JSON.stringify(toJSON({ data: { labelsEnabled: enabled }, context: {} }));
  const status = await page.evaluate(
    async ({ fn, body }) => {
      const res = await fetch(`/_serverFn/${fn}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-tsr-serverfn": "true" },
        body,
      });
      return res.status;
    },
    { fn: saveFn, body },
  );
  assert.equal(status, 200, `save labelsEnabled ${enabled}`);
}

async function serverHouses() {
  const html = await (await fetch(`${origin}/`)).text();
  const match = html.match(/data-houses="(on|off)"/);
  return match ? match[1] : null;
}

function probe() {
  const shown = (el) => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    const x = Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
    const y = Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
    const top = document.elementFromPoint(x, y);
    return Boolean(top && (el === top || el.contains(top)));
  };
  const box = (el) => {
    if (!(el instanceof Element)) return null;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return null;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    return rect;
  };
  const header = document.querySelector(".web-header");
  const tab = document.querySelector(".tab-bar");
  const headerShown = shown(header);
  const tabShown = shown(tab);
  const housesNav = shown(document.querySelector('.web-header .web-nav a[href="/houses"]'));
  const housesTab = shown(document.querySelector('.tab-bar a[href="/houses"]'));
  let emptySlot = false;
  let tabCount = 0;
  let tabWidths = [];
  if (tabShown) {
    const ul = tab.querySelector("ul");
    const lis = [...ul.children].filter((li) => box(li));
    tabCount = lis.length;
    tabWidths = lis.map((li) => Math.round(li.getBoundingClientRect().width));
    const ulRect = ul.getBoundingClientRect();
    const sum = lis.reduce((total, li) => total + li.getBoundingClientRect().width, 0);
    emptySlot = ulRect.width - sum > ulRect.width * 0.12;
  }
  const navLinks = headerShown
    ? [...header.querySelectorAll(".web-nav a")].filter((link) => box(link))
    : [];
  const gaps = [];
  for (let index = 1; index < navLinks.length; index += 1) {
    const prev = navLinks[index - 1].getBoundingClientRect();
    const next = navLinks[index].getBoundingClientRect();
    gaps.push(Math.round(next.left - prev.right));
  }
  const navEven = gaps.length === 0 || Math.max(...gaps) - Math.min(...gaps) <= 1;
  const marks = (headerShown ? navLinks : tabShown ? [...tab.querySelectorAll("a")].filter((link) => box(link)) : []).map(
    (link) => ({
      label: (link.textContent || "").replace(/\s+/g, " ").trim(),
      x: Math.round(link.getBoundingClientRect().x),
    }),
  );
  return {
    chrome: headerShown || tabShown,
    headerShown,
    tabShown,
    housesNav,
    housesTab,
    emptySlot,
    tabCount,
    tabWidths,
    navEven,
    gaps,
    marks,
    attr: document.documentElement.getAttribute("data-houses"),
  };
}

function isViteModule(url) {
  return (
    url.includes("/src/") ||
    url.includes("/@id/") ||
    url.includes("/@fs/") ||
    url.includes("/@vite/") ||
    url.includes("/@react-refresh") ||
    url.includes("/node_modules/")
  );
}

async function bootGuest(browser, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    locale: "en-GB",
  });
  const now = new Date().toISOString();
  await context.addCookies([
    { name: "lt_consent", value: "granted", url: origin },
    { name: "lt_consent_basis", value: "explicit", url: origin },
    { name: "lt_consent_at", value: now, url: origin },
    { name: "lt_consent_v", value: "1", url: origin },
    { name: "lt_region", value: "eu", url: origin },
  ]);
  await context.addInitScript(
    ([boot, guide, coach]) => {
      try {
        sessionStorage.setItem(boot, "done");
        localStorage.setItem(guide, "done");
        localStorage.setItem(coach, "done");
      } catch {
        /* private mode */
      }
      const samples = [];
      window.__housesEarly = samples;
      const shown = (el) => {
        if (!(el instanceof Element)) return false;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return false;
        const x = Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
        const y = Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
        const top = document.elementFromPoint(x, y);
        return Boolean(top && (el === top || el.contains(top)));
      };
      const tick = () => {
        const root = document.documentElement;
        if (!root) return;
        samples.push({
          housesNav: shown(document.querySelector('.web-header .web-nav a[href="/houses"]')),
          housesTab: shown(document.querySelector('.tab-bar a[href="/houses"]')),
          header: shown(document.querySelector(".web-header")),
          tab: shown(document.querySelector(".tab-bar")),
          attr: root.getAttribute("data-houses"),
        });
        if (samples.length > 480) samples.shift();
      };
      try {
        tick();
      } catch (error) {
        window.__housesEarlyError = String(error);
      }
      setInterval(() => {
        try {
          tick();
        } catch (error) {
          window.__housesEarlyError = String(error);
        }
      }, 250);
    },
    [BOOT_SKIP_KEY, STYLE_GUIDE_KEY, BROWSE_COACH_KEY],
  );
  const page = await context.newPage();
  // Dev serves one module per request. Warm the cache first, then throttle the
  // measured load so the settings call is slow without timing out the suite.
  await page.goto(`${origin}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForResponse((response) => isSettingsGet(response.url()), { timeout: 20_000 });
  const seenFns = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.includes("/_serverFn/")) return;
    const id = new URL(url).pathname.split("/").pop() || "";
    let name = id.slice(0, 24);
    try {
      name = JSON.parse(Buffer.from(id, "base64url").toString()).export;
    } catch {
      /* not a server-fn id */
    }
    if (!seenFns.includes(name)) seenFns.push(name);
  });
  let settingsResponse = false;
  let settingsHits = 0;
  // Vite dev is one request per module. At 400 kbps that graph does not finish
  // before the suite's budget, so the settings call never starts. Module bodies
  // are fetched from the test process (not the throttled page). The document
  // and getAppSettings still go through CDP throttling, and settings is held
  // for 5s so the first paint cannot wait on it.
  await page.route(
    (url) => isViteModule(url.toString()),
    async (route) => {
      try {
        const response = await route.fetch();
        await route.fulfill({ response });
      } catch {
        await route.continue().catch(() => {});
      }
    },
  );
  await page.route(`**/_serverFn/${getFn}`, async (route) => {
    settingsHits += 1;
    try {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      await route.continue();
    } catch {
      /* The page can close while a delayed route is still in flight. */
    }
  });
  page.on("response", (response) => {
    if (response.url().includes(`/_serverFn/${getFn}`)) settingsResponse = true;
  });
  const client = await context.newCDPSession(page);
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
    latency: 400,
  });
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  return {
    context,
    page,
    sawSettings() {
      return settingsResponse;
    },
    settingsHits() {
      return settingsHits;
    },
    seenFns() {
      return seenFns;
    },
  };
}

async function sample(page, viewport, sawSettings) {
  await page.goto(`${origin}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForFunction(
    () => {
      const header = document.querySelector(".web-header");
      const tab = document.querySelector(".tab-bar");
      const open = (el) => {
        if (!(el instanceof Element)) return false;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== "none" && rect.width > 2 && rect.height > 2;
      };
      return open(header) || open(tab);
    },
    null,
    { timeout: 20_000 },
  );
  const started = Date.now();
  // The in-page timer already samples every 250ms. Polling the heavy layout
  // probe that often stalls hydration under CPU throttling, so only layout
  // is measured once getAppSettings has come back.
  while (Date.now() - started < 60_000 && !sawSettings()) {
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(800);
  const samples = [];
  for (let i = 0; i < 4; i += 1) {
    samples.push(await page.evaluate(probe));
    await page.waitForTimeout(300);
  }
  if (shots) {
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: `${shots}/${viewport.file}.png` });
  }
  return samples.filter((row) => row.chrome);
}

function assertStable(painted, width) {
  assert.ok(painted.length >= 4, `chrome painted too few times at ${width}`);
  const first = painted[0].marks.map((mark) => mark.label);
  for (const row of painted) {
    assert.deepEqual(
      row.marks.map((mark) => mark.label),
      first,
      `nav items changed at ${width}`,
    );
    row.marks.forEach((mark, index) => {
      assert.ok(
        Math.abs(mark.x - painted[0].marks[index].x) <= 2,
        `${mark.label} shifted at ${width} (${painted[0].marks[index].x} -> ${mark.x})`,
      );
    });
  }
}

const browser = await chromium.launch({ headless: true });
const adminContext = await browser.newContext();
const admin = await adminContext.newPage();
let original = true;
let changed = false;
try {
  await fillAdminLogin(admin, origin);
  original = await readLabels(admin);
  await saveLabels(admin, false);
  changed = true;
  assert.equal(await serverHouses(), "off", "server HTML must say data-houses=off");

  for (const viewport of viewports) {
    const guest = await bootGuest(browser, viewport);
    try {
      const painted = await sample(guest.page, { ...viewport, file: `after-off-${viewport.name}` }, guest.sawSettings);
      assert.ok(
        guest.sawSettings(),
        `getAppSettings never returned at ${viewport.name} (hits ${guest.settingsHits()}, fns ${guest.seenFns().join(",")})`,
      );
      assert.ok(painted.length >= 4, `no chrome at ${viewport.name}`);
      for (const row of painted) {
        assert.equal(row.housesNav, false, `header Houses flashed at ${viewport.name}`);
        assert.equal(row.housesTab, false, `tab Houses flashed at ${viewport.name}`);
        assert.equal(row.attr, "off", `data-houses drifted at ${viewport.name}`);
        if (row.tabShown) {
          assert.equal(row.emptySlot, false, `empty tab cell at ${viewport.name}`);
          assert.equal(row.tabCount, 3, `tab bar kept a Houses column at ${viewport.name}`);
          const widths = row.tabWidths;
          assert.ok(Math.max(...widths) - Math.min(...widths) <= 2, `uneven tabs at ${viewport.name}`);
        }
        if (row.headerShown) {
          assert.equal(row.navEven, true, `header gaps ${row.gaps} at ${viewport.name}`);
        }
      }
      assertStable(painted, viewport.name);
      const earlyState = await guest.page.evaluate(() => ({
        n: (window.__housesEarly || []).length,
        error: window.__housesEarlyError || "",
        rows: window.__housesEarly || [],
      }));
      assert.ok(earlyState.n >= 4, `early samples missing at ${viewport.name} (${earlyState.error})`);
      for (const row of earlyState.rows) {
        assert.equal(row.housesNav, false, `header Houses flashed before paint settled at ${viewport.name}`);
        assert.equal(row.housesTab, false, `tab Houses flashed before paint settled at ${viewport.name}`);
      }
      console.log("off", viewport.name, "samples", painted.length, "early", earlyState.n);
    } finally {
      await guest.context.close();
    }
  }

  await saveLabels(admin, true);
  assert.equal(await serverHouses(), "on", "server HTML must say data-houses=on");

  for (const viewport of viewports) {
    const guest = await bootGuest(browser, viewport);
    try {
      const painted = await sample(guest.page, { ...viewport, file: `after-on-${viewport.name}` }, guest.sawSettings);
      assert.ok(guest.sawSettings(), `getAppSettings never returned at ${viewport.name} (on)`);
      assert.ok(painted.length >= 4, `no chrome at ${viewport.name} (on)`);
      for (const row of painted) {
        const visible = row.headerShown ? row.housesNav : row.housesTab;
        assert.equal(visible, true, `Houses missing at ${viewport.name}`);
        assert.equal(row.attr, "on", `data-houses drifted at ${viewport.name} (on)`);
        if (row.tabShown) assert.equal(row.emptySlot, false, `empty tab cell at ${viewport.name} (on)`);
      }
      assertStable(painted, viewport.name);
      const early = await guest.page.evaluate(() => window.__housesEarly || []);
      const withChrome = early.filter((row) => row.header || row.tab);
      assert.ok(withChrome.length >= 4, `early chrome samples missing at ${viewport.name} (on)`);
      for (const row of withChrome) {
        const visible = row.header ? row.housesNav : row.housesTab;
        assert.equal(visible, true, `Houses missing during throttled paint at ${viewport.name}`);
        assert.equal(row.attr, "on", `data-houses drifted early at ${viewport.name} (on)`);
      }
      console.log("on", viewport.name, "samples", painted.length, "early", withChrome.length);
    } finally {
      await guest.context.close();
    }
  }
} finally {
  if (changed) {
    await saveLabels(admin, original);
  }
  await adminContext.close();
  await browser.close();
}

console.log("houses nav flash ok");
