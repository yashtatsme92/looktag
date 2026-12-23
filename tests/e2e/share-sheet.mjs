#!/usr/bin/env node
/**
 * Share sheet below 1024, and the landscape Share popover close rules.
 * Phone 390 and tablet 834 open "Share look". 1024 / 1112 / 1280 keep the popover.
 */
import { chromium } from "playwright";
import { resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const LOOK = "/looks/seed-sunday-coat";
let failed = false;

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function openLook(page) {
  await page.goto(`${origin}${LOOK}`, { waitUntil: "networkidle", timeout: 30_000 });
  await page.getByRole("button", { name: "Share" }).waitFor({ timeout: 15_000 });
}

async function hideNativeShare(page) {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      get() {
        return undefined;
      },
    });
  });
}

async function sheetFlow(browser, viewport, label) {
  const context = await browser.newContext({
    viewport,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  await hideNativeShare(page);
  await openLook(page);

  await page.getByRole("button", { name: "Share" }).click();
  const sheet = page.locator("[data-share-sheet]");
  await sheet.waitFor({ timeout: 5_000 });
  const title = (await sheet.getByRole("heading", { name: "Share look" }).count()) > 0;
  const copy = (await sheet.getByRole("button", { name: "Copy link" }).count()) > 0;
  const via = (await sheet.getByRole("button", { name: "Share via…" }).count()) === 0;
  const cancel = (await sheet.getByRole("button", { name: "Cancel" }).count()) > 0;
  const popover = (await page.locator(".wide-share").count()) === 0;
  record(`${label}.sheet-rows`, title && copy && via && cancel && popover, `title=${title} copy=${copy} noVia=${via} cancel=${cancel}`);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  record(`${label}.no-overflow`, overflow);

  await sheet.getByRole("button", { name: "Copy link" }).click();
  const copiedToast = await page.getByText("Link copied").first().waitFor({ timeout: 4_000 }).then(() => true).catch(() => false);
  const copiedInline = (await sheet.getByRole("button", { name: "Link copied" }).count()) > 0;
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  record(
    `${label}.copy-link`,
    (copiedToast || copiedInline) && clip.includes("/looks/seed-sunday-coat") && !clip.includes("?"),
    `toast=${copiedToast} inline=${copiedInline} clip=${clip}`,
  );

  await page.keyboard.press("Escape");
  const closed = await sheet.waitFor({ state: "hidden", timeout: 4_000 }).then(() => true).catch(() => false);
  const focus = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Share");
  record(`${label}.escape-focus`, closed && focus, `closed=${closed} focus=${focus}`);

  await page.getByRole("button", { name: "Share" }).click();
  await sheet.waitFor({ timeout: 5_000 });
  await page.locator(".look-sheet-scrim").click({ position: { x: 8, y: 8 } });
  const scrimClosed = await sheet.waitFor({ state: "hidden", timeout: 4_000 }).then(() => true).catch(() => false);
  record(`${label}.scrim`, scrimClosed);

  await page.getByRole("button", { name: "Share" }).click();
  await sheet.waitFor({ timeout: 5_000 });
  await sheet.getByRole("button", { name: "Cancel" }).click();
  const cancelClosed = await sheet.waitFor({ state: "hidden", timeout: 4_000 }).then(() => true).catch(() => false);
  const cancelFocus = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Share");
  record(`${label}.cancel`, cancelClosed && cancelFocus, `closed=${cancelClosed} focus=${cancelFocus}`);

  await context.close();
}

async function popoverFlow(browser, viewport, label) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await openLook(page);

  const share = page.getByRole("button", { name: "Share" });
  await share.click();
  const popover = page.locator(".wide-share");
  await popover.waitFor({ timeout: 5_000 });
  record(`${label}.opens`, (await page.locator("[data-share-sheet]").count()) === 0);
  record(`${label}.expanded`, (await share.getAttribute("aria-expanded")) === "true");

  await page.keyboard.press("Escape");
  const escClosed = await popover.waitFor({ state: "hidden", timeout: 4_000 }).then(() => true).catch(() => false);
  const escFocus = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Share");
  const escExpanded = (await share.getAttribute("aria-expanded")) === "false";
  record(`${label}.escape`, escClosed && escFocus && escExpanded, `closed=${escClosed} focus=${escFocus} expanded=${escExpanded}`);

  await share.click();
  await popover.waitFor({ timeout: 5_000 });
  await page.locator(".wide-plate-canvas, .look-plate-canvas").first().click({ position: { x: 24, y: 24 } });
  const outsideClosed = await popover.waitFor({ state: "hidden", timeout: 4_000 }).then(() => true).catch(() => false);
  record(`${label}.outside-click`, outsideClosed);

  await share.click();
  await popover.waitFor({ timeout: 5_000 });
  const follow = page.getByRole("button", { name: /^Follow/ }).first();
  if (await follow.count()) {
    await follow.click();
    const account = page.locator("[data-vaul-drawer], [role='dialog']").filter({ hasText: /Sign in to follow|Continue with email|Continue to sign in/ });
    const accountShown = await account.first().waitFor({ timeout: 5_000 }).then(() => true).catch(() => false);
    const shareGone = (await popover.count()) === 0;
    record(`${label}.follow-closes-share`, accountShown && shareGone, `account=${accountShown} shareGone=${shareGone}`);
    await page.keyboard.press("Escape");
  } else {
    await page.getByRole("button", { name: "Save" }).click();
    const account = page.locator("[data-vaul-drawer]");
    const accountShown = await account.first().waitFor({ timeout: 5_000 }).then(() => true).catch(() => false);
    const shareGone = (await popover.count()) === 0;
    record(`${label}.save-closes-share`, accountShown && shareGone, `account=${accountShown} shareGone=${shareGone}`);
    await page.keyboard.press("Escape");
  }

  await share.click();
  await popover.waitFor({ timeout: 5_000 });
  await page.getByRole("button", { name: "Shop whole look" }).click();
  const shopShown = await page.locator(".look-sheet").waitFor({ timeout: 5_000 }).then(() => true).catch(() => false);
  const shareGoneForShop = (await popover.count()) === 0;
  record(`${label}.shop-closes-share`, shopShown && shareGoneForShop, `shop=${shopShown} shareGone=${shareGoneForShop}`);

  await context.close();
}

const browser = await chromium.launch();
try {
  await sheetFlow(browser, { width: 390, height: 844 }, "phone-390");
  await sheetFlow(browser, { width: 834, height: 1194 }, "tablet-834");
  await popoverFlow(browser, { width: 1024, height: 768 }, "wide-1024");
  await popoverFlow(browser, { width: 1112, height: 834 }, "wide-1112");
  await popoverFlow(browser, { width: 1280, height: 800 }, "desktop-1280");
} finally {
  await browser.close();
}

if (failed) process.exit(1);
