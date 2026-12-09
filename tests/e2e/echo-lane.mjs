#!/usr/bin/env node
/**
 * Echo lane (#91, #92, #93, #125).
 * Look detail opens More like this in place. Back and deep links follow #94.
 * Screenshots: docs/echo-shots/lane-390.png, lane-834.png, lane-1280.png, lane-390-reduce.png.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const LOOK = "/looks/seed-sunday-coat";
const SHOTS = new URL("../../docs/echo-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const viewports = [
  { name: "390", width: 390, height: 844, cols: 2, chips: 2, below: "photo" },
  { name: "834", width: 834, height: 1194, cols: 2, chips: 4, below: "photo" },
  { name: "1194", width: 1194, height: 834, cols: 3, chips: 4, below: "split" },
  { name: "1280", width: 1280, height: 800, cols: 4, chips: 4, below: "split" },
  { name: "1440", width: 1440, height: 900, cols: 4, chips: 4, below: "split" },
];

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

async function openLook(page) {
  await page.goto(`${origin}${LOOK}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator(".look-plate-canvas, .wide-plate").first().waitFor({ timeout: 20_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].some((button) =>
        Object.keys(button).some((key) => key.startsWith("__reactProps")),
      ),
    null,
    { timeout: 20_000 },
  );
  await page.getByRole("button", { name: "Echo", exact: true }).first().waitFor({ timeout: 15_000 });
}

async function readScroll(page) {
  return page.evaluate(() => {
    const plate = document.querySelector(".look-plate");
    if (plate && getComputedStyle(plate).overflowY === "auto") return plate.scrollTop;
    return window.scrollY;
  });
}

async function nudgeScroll(page) {
  return page.evaluate(() => {
    const plate = document.querySelector(".look-plate");
    const scroller = plate && getComputedStyle(plate).overflowY === "auto" ? plate : document.scrollingElement;
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const next = Math.min(180, max);
    if (scroller === document.scrollingElement) window.scrollTo(0, next);
    else scroller.scrollTop = next;
    return scroller === document.scrollingElement ? window.scrollY : scroller.scrollTop;
  });
}

async function openLane(page) {
  const before = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Echo", exact: true }).first().click();
  const lane = page.locator("[data-echo-lane]");
  await lane.waitFor({ state: "visible", timeout: 10_000 });
  await page.locator("[data-echo-lane] [data-look-id]").first().waitFor({ timeout: 10_000 });
  return before;
}

function shotFile(name) {
  return new URL(`lane-${name}.png`, SHOTS);
}

async function hideDevOverlay(page) {
  await page.evaluate(() => {
    document.querySelectorAll("vite-error-overlay").forEach((node) => node.remove());
  });
}

async function assertLane(page, viewport) {
  const before = await openLane(page);
  const url = new URL(page.url());
  record(`${viewport.name}.path`, url.pathname === before && url.searchParams.get("echo") === "1", url.pathname + url.search);

  const place = await page.evaluate((below) => {
    const lane = document.querySelector("[data-echo-lane]");
    const photo = document.querySelector(".look-plate-canvas") || document.querySelector(".wide-plate");
    const split = document.querySelector(".wide-split");
    const anchor = below === "split" ? split : photo;
    if (!lane || !anchor) return { ok: false, reason: "missing" };
    const laneBox = lane.getBoundingClientRect();
    const anchorBox = anchor.getBoundingClientRect();
    const grid = lane.querySelector(".echo-lane-grid");
    const chips = lane.querySelector(".echo-refine");
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
    const chipCols = chips ? getComputedStyle(chips).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
    const echo = [...document.querySelectorAll("button")].find((node) => {
      const name = (node.getAttribute("aria-label") || node.textContent || "").replace(/\s+/g, " ").trim();
      const rect = node.getBoundingClientRect();
      return name === "Echo" && rect.width > 2 && rect.height > 2;
    });
    const echoStyle = echo ? getComputedStyle(echo) : null;
    return {
      ok: laneBox.top >= anchorBox.bottom - 2,
      laneTop: Math.round(laneBox.top),
      anchorBottom: Math.round(anchorBox.bottom),
      cols,
      chipCols,
      echoPosition: echoStyle ? echoStyle.position : "",
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      oldCopy: document.body.innerText.includes("More like this look"),
      kicker: lane.querySelector(".echo-lane-kicker")?.textContent?.trim() ?? "",
      from: lane.querySelector(".echo-lane-from")?.textContent?.trim() ?? "",
      zero: /0 results/i.test(lane.innerText),
      ids: [...lane.querySelectorAll("[data-look-id]")].map((node) => node.getAttribute("data-look-id")),
      anchorMoods: (lane.getAttribute("data-anchor-moods") || "").split(/\s+/).filter(Boolean),
      moods: [...lane.querySelectorAll("[data-look-id]")].map((node) => (node.getAttribute("data-moods") || "").split(/\s+/).filter(Boolean)),
    };
  }, viewport.below);

  record(
    `${viewport.name}.below-${viewport.below}`,
    place.ok,
    `lane ${place.laneTop} anchor ${place.anchorBottom}`,
  );
  record(`${viewport.name}.columns`, place.cols === viewport.cols, String(place.cols));
  record(`${viewport.name}.chips`, place.chipCols === viewport.chips, String(place.chipCols));
  record(`${viewport.name}.kicker`, place.kicker === "More like this" && place.from === "From Sunday Coat", `${place.kicker} | ${place.from}`);
  record(`${viewport.name}.no-old-copy`, place.oldCopy === false);
  record(`${viewport.name}.no-empty`, place.zero === false && place.ids.length > 0 && !place.ids.includes("seed-sunday-coat"), place.ids.slice(0, 4).join(","));
  record(
    `${viewport.name}.echo-not-sticky`,
    place.echoPosition !== "fixed" && place.echoPosition !== "sticky",
    place.echoPosition,
  );
  record(`${viewport.name}.no-x-scroll`, place.overflow <= 1, String(place.overflow));

  const overlaps = place.moods.map((moods) => moods.filter((mood) => place.anchorMoods.includes(mood)).length);
  const best = overlaps[0] ?? 0;
  record(
    `${viewport.name}.shared-moods`,
    best > 0 && overlaps.every((count) => count <= best),
    overlaps.slice(0, 6).join(","),
  );

  const live = (await page.locator("[data-echo-lane] .echo-live").first().textContent())?.trim() ?? "";
  record(`${viewport.name}.sr`, live === "Showing looks like Sunday Coat", live);

  if (viewport.name === "390" || viewport.name === "834" || viewport.name === "1280") {
    await hideDevOverlay(page);
    await page.screenshot({ path: shotFile(viewport.name).pathname, fullPage: true });
  }
}

async function assertRefineAndBack(page, viewport) {
  const before = await nudgeScroll(page);
  await openLane(page);
  await page.getByRole("button", { name: "Darker", exact: true }).click();
  await page.getByRole("button", { name: "Lighter", exact: true }).click();
  await page.locator(".echo-trail").waitFor({ timeout: 5_000 });
  const trail = ((await page.locator(".echo-trail").textContent()) || "").replace(/\s+/g, " ").trim();
  record(`${viewport.name}.trail`, trail === "Darker · Lighter", trail);
  const live = ((await page.locator(".echo-live").first().textContent()) || "").trim();
  record(
    `${viewport.name}.sr-trail`,
    live === "Showing looks like Sunday Coat, Darker, Lighter",
    live,
  );
  await page.getByRole("button", { name: "Back one step", exact: true }).click();
  const afterStep = ((await page.locator(".echo-trail").textContent()) || "").replace(/\s+/g, " ").trim();
  record(`${viewport.name}.back-one-step`, afterStep === "Darker", afterStep);
  record(`${viewport.name}.trail-not-link`, (await page.locator("a.echo-trail, .echo-trail a").count()) === 0);

  await page.goBack();
  await page.locator("[data-echo-lane]").waitFor({ state: "hidden", timeout: 8_000 }).catch(() => {});
  await page
    .waitForFunction(
      (expected) => {
        const plate = document.querySelector(".look-plate");
        const y = plate && getComputedStyle(plate).overflowY === "auto" ? plate.scrollTop : window.scrollY;
        return Math.abs(y - expected) <= 4;
      },
      before,
      { timeout: 4_000 },
    )
    .catch(() => {});
  const closed = (await page.locator("[data-echo-lane]").count()) === 0;
  const backUrl = new URL(page.url());
  const scroll = await readScroll(page);
  record(
    `${viewport.name}.browser-back-leaves`,
    closed && !backUrl.searchParams.has("echo") && backUrl.pathname === LOOK,
    backUrl.pathname + backUrl.search,
  );
  record(`${viewport.name}.scroll-restored`, Math.abs(scroll - before) <= 4, `before ${before} after ${scroll}`);
}

async function assertTileReturn(page) {
  await openLane(page);
  await page.getByRole("button", { name: "More tailored", exact: true }).click();
  await page.locator(".echo-trail").waitFor({ timeout: 5_000 });
  const y = await readScroll(page);
  const tile = page.locator("[data-echo-lane] a.wide-tile-hit").first();
  const href = await tile.getAttribute("href");
  await tile.click();
  await page.waitForURL((url) => !url.pathname.endsWith("seed-sunday-coat"), { timeout: 15_000 });
  record("1280.tile-leaves", !new URL(page.url()).pathname.endsWith("seed-sunday-coat"), href || "");
  await page.goBack();
  await page.locator("[data-echo-lane]").waitFor({ timeout: 10_000 });
  const trail = ((await page.locator(".echo-trail").textContent()) || "").replace(/\s+/g, " ").trim();
  const back = await readScroll(page);
  const url = new URL(page.url());
  record("1280.tile-back-lane", url.pathname === LOOK && url.searchParams.get("echo") === "1" && trail === "More tailored", trail);
  record("1280.tile-back-scroll", Math.abs(back - y) <= 4, `before ${y} after ${back}`);
}

async function assertKeyboard(page) {
  const echo = page.getByRole("button", { name: "Echo", exact: true }).first();
  await echo.focus();
  await page.keyboard.press("Enter");
  await page.locator("[data-echo-lane]").waitFor({ timeout: 10_000 });
  const focused = await page.evaluate(() => document.activeElement?.className ?? "");
  record("390.focus-heading", focused.includes("echo-lane-from"), focused);
  await page.keyboard.press("Escape");
  await page.locator("[data-echo-lane]").waitFor({ state: "hidden", timeout: 8_000 });
  const backTo = await page.evaluate(() => {
    const el = document.activeElement;
    const name = (el?.getAttribute("aria-label") || el?.textContent || "").replace(/\s+/g, " ").trim();
    return name;
  });
  record("390.focus-returns", backTo === "Echo", backTo);
}

async function assertDeepLink(page) {
  await page.goto(`${origin}${LOOK}?echo=1`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator("[data-echo-lane]").waitFor({ timeout: 15_000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-echo-lane]").waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].some((button) =>
        Object.keys(button).some((key) => key.startsWith("__reactProps")),
      ),
    null,
    { timeout: 20_000 },
  );
  record("390.deep-link-restores", new URL(page.url()).searchParams.get("echo") === "1");
  await page.getByRole("button", { name: "Back", exact: true }).first().click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 15_000 });
  const y = await page.evaluate(() => {
    const plate = document.querySelector(".look-plate");
    if (plate && getComputedStyle(plate).overflowY === "auto") return plate.scrollTop;
    const feed = document.querySelector("[data-scroll-restoration-id='feed']");
    if (feed) return feed.scrollTop;
    return window.scrollY;
  });
  const home = new URL(page.url());
  record("390.deep-back-home", home.pathname === "/" && !home.hash.includes("echo") && y <= 4, `${home.pathname}${home.hash} y=${y}`);
}

async function assertReducedMotion(page) {
  await openLook(page);
  await openLane(page);
  const motion = await page.locator("[data-echo-lane]").evaluate((el) => {
    const style = getComputedStyle(el);
    const tile = el.querySelector(".echo-tile");
    const tileStyle = tile ? getComputedStyle(tile) : null;
    return {
      duration: style.transitionDuration,
      transform: style.transform,
      tileDuration: tileStyle ? tileStyle.transitionDuration : "",
      tileTransform: tileStyle ? tileStyle.transform : "",
    };
  });
  const still = (value) => value === "none" || value === "matrix(1, 0, 0, 1, 0, 0)";
  const instant = (value) => /^0s(, 0s)*$/.test(value);
  record(
    "390.reduced-motion",
    instant(motion.duration) && still(motion.transform) && instant(motion.tileDuration) && still(motion.tileTransform),
    JSON.stringify(motion),
  );
  await hideDevOverlay(page);
  await page.screenshot({ path: shotFile("390-reduce").pathname, fullPage: true });
}

async function assertHeadingClearsHeader(page, name) {
  await openLane(page);
  const box = await page.evaluate(() => {
    const header = document.querySelector(".web-header");
    const heading = document.querySelector(".echo-lane-from");
    const kicker = document.querySelector(".echo-lane-kicker");
    const headerBox = header?.getBoundingClientRect();
    const headingBox = heading?.getBoundingClientRect();
    const kickerBox = kicker?.getBoundingClientRect();
    return {
      focused: document.activeElement?.classList.contains("echo-lane-from") === true,
      headerBottom: headerBox ? headerBox.bottom : 0,
      headingTop: headingBox ? headingBox.top : -1,
      kickerTop: kickerBox ? kickerBox.top : -1,
    };
  });
  record(
    `${name}.heading-below-header`,
    box.focused && box.headingTop >= box.headerBottom - 0.5 && box.kickerTop >= box.headerBottom - 0.5,
    JSON.stringify(box),
  );
}

async function assertEscapeDeepLink(page, name) {
  await page.goto(`${origin}${LOOK}?echo=1`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator("[data-echo-lane]").waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].some((button) =>
        Object.keys(button).some((key) => key.startsWith("__reactProps")),
      ),
    null,
    { timeout: 20_000 },
  );
  await page.keyboard.press("Escape");
  await page.locator("[data-echo-lane]").waitFor({ state: "hidden", timeout: 8_000 });
  const stayed = new URL(page.url());
  record(
    `${name}.escape-stays-on-look`,
    stayed.pathname === LOOK && !stayed.searchParams.has("echo"),
    stayed.pathname + stayed.search,
  );
  await page.goto(`${origin}${LOOK}?echo=1`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator("[data-echo-lane]").waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].some((button) =>
        Object.keys(button).some((key) => key.startsWith("__reactProps")),
      ),
    null,
    { timeout: 20_000 },
  );
  await page.getByRole("button", { name: "Back", exact: true }).first().click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 15_000 });
  record(`${name}.deep-back-home`, new URL(page.url()).pathname === "/");
}

async function assertShopEscape(page) {
  const decline = page.locator("[data-consent-banner] button").filter({ hasText: /^(Decline|Opt out)$/ });
  if (await decline.count()) {
    await decline.first().click();
    await page.locator("[data-consent-banner]").first().waitFor({ state: "detached", timeout: 8_000 });
  }
  await openLane(page);
  await page.locator(".look-plate-shop, .look-plate-shop-whole").first().click();
  const sheet = page.getByRole("dialog", { name: "Shop this look" });
  await sheet.waitFor({ state: "visible", timeout: 8_000 });
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "hidden", timeout: 8_000 });
  const mid = new URL(page.url());
  const laneOpen = (await page.locator("[data-echo-lane]").count()) === 1;
  record(
    "390.escape-shop-keeps-lane",
    laneOpen && mid.pathname === LOOK && mid.searchParams.get("echo") === "1",
    mid.pathname + mid.search,
  );
  await page.keyboard.press("Escape");
  await page.locator("[data-echo-lane]").waitFor({ state: "hidden", timeout: 8_000 });
  const end = new URL(page.url());
  record(
    "390.escape-then-closes-lane",
    end.pathname === LOOK && !end.searchParams.has("echo"),
    end.pathname + end.search,
  );
}

async function assertHomeGhost(page, name, width) {
  await page.goto(`${origin}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  const chrome = width >= 1024 ? "desktop" : "tablet";
  await page.waitForFunction((expected) => document.documentElement.getAttribute("data-chrome") === expected, chrome, {
    timeout: 15_000,
  });
  const echo = page
    .locator(chrome === "desktop" ? ".wide-leadrow" : ".wide-leadcard")
    .getByRole("button", { name: "Echo", exact: true });
  await echo.waitFor({ timeout: 15_000 });
  const info = await echo.evaluate((el) => {
    const style = getComputedStyle(el);
    const parts = style.backgroundColor.match(/[\d.]+/g)?.map(Number) || [];
    const alpha = parts.length > 3 ? parts[3] : 1;
    const solid = alpha > 0.9 && parts[0] < 30 && parts[1] < 30 && parts[2] < 30;
    const save = [...(el.parentElement?.querySelectorAll("button") ?? [])].find((node) =>
      (node.getAttribute("aria-label") || "").startsWith("Save"),
    );
    const saveBg = save ? getComputedStyle(save).backgroundColor : "";
    return { solid, position: style.position, bg: style.backgroundColor, saveBg };
  });
  record(
    `${name}.home-ghost`,
    !info.solid && info.position !== "fixed" && info.position !== "sticky" && info.bg === info.saveBg,
    JSON.stringify(info),
  );
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: "en-GB",
    });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertLane(page, viewport);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertRefineAndBack(page, { name: "390" });
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB" });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertTileReturn(page);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertKeyboard(page);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    await prime(context);
    const page = await context.newPage();
    await assertDeepLink(page);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertShopEscape(page);
    await context.close();
  }

  for (const name of ["834", "1280"]) {
    const viewport = viewports.find((item) => item.name === name);
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: "en-GB",
    });
    await prime(context);
    const page = await context.newPage();
    await openLook(page);
    await assertHeadingClearsHeader(page, name);
    await context.close();

    const fresh = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: "en-GB",
    });
    await prime(fresh);
    const deep = await fresh.newPage();
    await assertEscapeDeepLink(deep, name);
    await fresh.close();
  }

  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "en-GB",
      reducedMotion: "reduce",
    });
    await prime(context);
    const page = await context.newPage();
    await assertReducedMotion(page);
    await context.close();
  }

  for (const name of ["834", "1194", "1280", "1440"]) {
    const viewport = viewports.find((item) => item.name === name);
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: "en-GB",
    });
    await prime(context);
    const page = await context.newPage();
    await assertHomeGhost(page, name, viewport.width);
    await context.close();
  }
} finally {
  await browser.close();
}

if (failed) process.exit(1);
