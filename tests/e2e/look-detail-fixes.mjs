#!/usr/bin/env node
/**
 * Look detail fixes: tablet Shop whole look stays on the sheet, seeded creator
 * pages resolve, piece thumbs centre on the pin, Sun-Bleached Linen accounts
 * for every pin, and pins are a 28px mark with no pulse.
 * Also: at 820 and 834 a pin tap opens only the piece card; Shop this look opens from the Shop button.
 * Ghost wide-panel Shop buttons at 1024 and 1112 (1280 stays solid).
 */
import { chromium } from "playwright";
import { SEED_LOOKS } from "../../src/lib/looks/seed.ts";
import { EDITORIAL_USER_ID } from "../../src/lib/looks/types.ts";
import { pieceThumbCrop } from "../../src/lib/looks/piece-thumb.ts";
import { resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const SUN = "seed-sofia-sun-bleached-linen";
const widths = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "tablet834", width: 834, height: 1194 },
  { name: "wide1024", width: 1024, height: 768 },
  { name: "wide1112", width: 1112, height: 834 },
  { name: "desktop", width: 1280, height: 800 },
];
let failed = false;

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/** Every visible pin selects the piece row with the matching pin number. */
async function assertWidePinRows(page, label) {
  const count = await page.locator(".tag-pin").count();
  record(`${label}.pins`, count > 0, String(count));
  for (let index = 0; index < count; index += 1) {
    const pin = page.locator(".tag-pin").nth(index);
    const pinNumber = (await pin.locator(".tag-pin-dot").innerText()).trim();
    await pin.click();
    const sheet = page.locator(".look-sheet");
    if (await sheet.waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false)) {
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
    }
    const selectedRow = page.locator(
      `.wide-prow.is-on .wide-prow-hit[aria-label^="Spotlight piece ${pinNumber},"]`,
    );
    const selected = await selectedRow.waitFor({ timeout: 6_000 }).then(() => true).catch(() => false);
    record(
      `${label}.pin${index}-selects-row`,
      selected && (await page.locator(".wide-prow.is-on").count()) === 1,
      `pin=${pinNumber}`,
    );
  }
}

/**
 * The dev server can paint a look before React hydrates it. A click before then
 * does nothing (desktop pin) or is ignored (consent Decline), which failed
 * desktop.pin-selects-row and phone390.meta-shop-gap-after-decline in CI.
 * React marks hydrated DOM nodes with __react* keys.
 */
async function waitForHydration(page, selector) {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return Boolean(el) && Object.keys(el).some((key) => key.startsWith("__react"));
    },
    selector,
    { timeout: 20_000 },
  );
}

async function dismissConsent(page) {
  const decline = page.locator("[data-consent-banner] button").filter({ hasText: /^(Decline|Opt out)$/ });
  if (await decline.count()) {
    await decline.first().click();
    await page.locator("[data-consent-banner]").first().waitFor({ state: "detached", timeout: 8_000 }).catch(() => {});
  }
}

async function openLook(page, id) {
  const url = `${origin}/looks/${id}`;
  let last;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.locator(".tag-pin, .pin-more").first().waitFor({ timeout: 20_000 });
      await dismissConsent(page);
      return;
    } catch (error) {
      last = error;
    }
  }
  throw last;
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

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  await prime(context);
  const page = await context.newPage();

  const creatorIds = [...new Set(SEED_LOOKS.map((look) => look.userId)), EDITORIAL_USER_ID];
  for (const userId of creatorIds) {
    const response = await page.request.get(`${origin}/creators/${userId}`);
    const html = await response.text();
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
    record(
      `creator.${userId}.200`,
      response.status() === 200 && !/Creator not found/i.test(title),
      `${response.status()} ${title}`,
    );
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/creators/${SEED_LOOKS.find((look) => look.creator === "Sofia Brandt").userId}`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("heading", { name: "Sofia Brandt" }).waitFor({ timeout: 12_000 });
  const sofiaText = await page.locator("body").innerText();
  record("creator.sofia.looks", /Sun-Bleached Linen/.test(sofiaText) && !/Creator not found/.test(sofiaText));

  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await page.goto(`${origin}/looks/${SUN}`, { waitUntil: "domcontentloaded" });
    await page.locator(".tag-pin, .pin-more").first().waitFor({ timeout: 12_000 });
    await page.waitForTimeout(400);
    const pins = await page.evaluate(() => {
      const dots = [...document.querySelectorAll(".tag-pin-dot")].map((dot) => {
        const style = getComputedStyle(dot);
        const box = dot.getBoundingClientRect();
        return {
          w: Math.round(box.width),
          h: Math.round(box.height),
          animation: style.animationName,
          iteration: style.animationIterationCount,
        };
      });
      const chip = document.querySelector(".pin-more")?.textContent?.trim() ?? "";
      const extra = Number(chip.match(/\+(\d+)/)?.[1] ?? 0);
      return { visible: document.querySelectorAll("[data-tag-pin]").length, extra, dots, chip };
    });
    record(
      `pins.${viewport.name}.accounted`,
      pins.visible + pins.extra === 4 && pins.visible > 0,
      JSON.stringify(pins),
    );
    record(
      `pins.${viewport.name}.size`,
      pins.dots.length === pins.visible && pins.dots.every((dot) => dot.w === 28 && dot.h === 28 && dot.iteration !== "infinite" && dot.animation !== "pin-pulse"),
      JSON.stringify(pins.dots),
    );
  }

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto(`${origin}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
  await page.locator(".look-plate .tag-pin").first().waitFor({ timeout: 12_000 });
  await dismissConsent(page);
  await page.locator(".tag-pin").nth(1).click();
  const card820 = page.locator(".look-plate-piece");
  await card820.waitFor({ state: "visible", timeout: 6_000 });
  record(
    "tablet.plate-pin-opens-card",
    (await card820.isVisible()) &&
      (await page.locator(".look-sheet").count()) === 0 &&
      (await page.locator(".look-sheet-scrim").count()) === 0 &&
      (await page.locator(".wide-look").count()) === 0,
  );
  await page.locator(".look-plate-dock .look-plate-shop, .look-plate-shop").first().click();
  const sheetOpen = page.locator(".look-sheet");
  await sheetOpen.waitFor({ timeout: 6_000 });
  await page.waitForTimeout(500);
  const sheet = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".look-sheet-row")];
    const shops = [...document.querySelectorAll(".look-sheet-shop")];
    return {
      rows: rows.length,
      shops: shops.length,
      thumbs: document.querySelectorAll(".look-sheet-thumb").length,
      whole: Boolean(document.querySelector(".look-sheet-whole")),
      ghost: shops.every((button) => {
        const style = getComputedStyle(button);
        return style.backgroundColor === "rgba(0, 0, 0, 0)" && style.color === "rgb(17, 17, 17)";
      }),
    };
  });
  record(
    "tablet.sheet-lists-pieces",
    sheet.rows === 4 && sheet.shops === 4 && sheet.thumbs === 4 && sheet.ghost,
    JSON.stringify(sheet),
  );

  await page.setViewportSize({ width: 834, height: 1194 });
  for (const look of SEED_LOOKS) {
    await openLook(page, look.id);
    await page.locator(".look-plate .tag-pin").first().waitFor({ timeout: 12_000 });
    await dismissConsent(page);
    const pinCount = await page.locator(".look-plate .tag-pin").count();
    record(`tablet834.${look.id}.pins`, pinCount > 0, String(pinCount));
    await page.locator(".look-plate .tag-pin").first().click();
    const card = page.locator(".look-plate-piece");
    const cardShown = await card.waitFor({ state: "visible", timeout: 6_000 }).then(() => true).catch(() => false);
    const sheetCount = await page.locator(".look-sheet").count();
    const scrimCount = await page.locator(".look-sheet-scrim").count();
    record(
      `tablet834.${look.id}.pin-opens-card`,
      cardShown && sheetCount === 0 && scrimCount === 0,
      `card=${cardShown} sheet=${sheetCount} scrim=${scrimCount}`,
    );
    if (cardShown) {
      await page.keyboard.press("Escape");
      await card.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
    }
  }

  // Regression: a pin tapped before React hydrates must still open the piece card.
  // After the consent choice is stored, later full loads in the same tab (Look A -> Look B,
  // or a look opened earlier) paint the pins before hydration, and that early tap was lost.
  {
    const fresh = await browser.newContext({ viewport: { width: 834, height: 1194 } });
    await prime(fresh);
    const tab = await fresh.newPage();
    const ids = SEED_LOOKS.map((look) => look.id);
    const lookA = ids[0];
    const lookB = ids[1];
    const sequence = [
      ["first-look", lookA],
      ["second-look", lookB],
      ["first-look-again", lookA],
      ["second-look-again", lookB],
    ];
    for (const [step, id] of sequence) {
      await openLook(tab, id);
      await tab.locator(".look-plate .tag-pin").first().waitFor({ timeout: 12_000 });
      await dismissConsent(tab);
      // Tap straight away, as a visitor can, without waiting for hydration.
      await tab.locator(".look-plate .tag-pin").first().click();
      const card = tab.locator(".look-plate-piece");
      const opened = await card
        .waitFor({ state: "visible", timeout: 6_000 })
        .then(() => true)
        .catch(() => false);
      const sheetCount = await tab.locator(".look-sheet").count();
      record(
        `tablet834.same-tab.${step}.pin-opens-card`,
        opened && sheetCount === 0,
        `${id} card=${opened} sheet=${sheetCount}`,
      );
      if (opened) {
        await tab.keyboard.press("Escape");
        await card.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
      }
    }
    await fresh.close();
  }

  for (const viewport of [
    { name: "wide1024", width: 1024, height: 768 },
    { name: "wide1112", width: 1112, height: 834 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${origin}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
    await page.locator(".wide-prow .wide-btn-primary").first().waitFor({ timeout: 12_000 });
    const ghost = await page.evaluate(() =>
      [...document.querySelectorAll(".wide-prow .wide-btn-primary")].map((button) => {
        const style = getComputedStyle(button);
        return {
          background: style.backgroundColor,
          color: style.color,
          border: style.borderTopColor,
        };
      }),
    );
    record(
      `${viewport.name}.shop-ghost`,
      ghost.length >= 1 &&
        ghost.every((button) => button.background === "rgba(0, 0, 0, 0)" && button.color === "rgb(17, 17, 17)" && button.border === "rgb(17, 17, 17)"),
      JSON.stringify(ghost),
    );
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/looks/${SUN}`, { waitUntil: "domcontentloaded" });
  await page.locator(".wide-pth").first().waitFor({ timeout: 10_000 });
  await page.waitForFunction(
    () => [...document.querySelectorAll(".wide-pth")].some((node) => node.getAttribute("data-crop-w")),
    null,
    { timeout: 8_000 },
  );
  const thumbs = await page.evaluate(() =>
    [...document.querySelectorAll(".wide-prow")].map((row) => {
      const thumb = row.querySelector(".wide-pth");
      return {
        name: row.querySelector(".wide-pnm")?.textContent ?? "",
        x: Number(thumb?.getAttribute("data-pin-x")),
        y: Number(thumb?.getAttribute("data-pin-y")),
        left: Number(thumb?.getAttribute("data-crop-left")),
        top: Number(thumb?.getAttribute("data-crop-top")),
        width: Number(thumb?.getAttribute("data-crop-w")),
        height: Number(thumb?.getAttribute("data-crop-h")),
        thumb: thumb?.clientWidth ?? 0,
        nw: thumb?.querySelector("img")?.naturalWidth ?? 0,
        nh: thumb?.querySelector("img")?.naturalHeight ?? 0,
        shopClass: row.querySelector(".wide-prow-acts button")?.className ?? "",
      };
    }),
  );
  const sandals = thumbs.find((row) => /Arizona sandals/.test(row.name));
  const expected = sandals
    ? pieceThumbCrop({ imageWidth: sandals.nw, imageHeight: sandals.nh, x: sandals.x, y: sandals.y, thumb: sandals.thumb })
    : null;
  const close = (a, b) => Math.abs(a - b) < 1.5;
  record(
    "thumb.sandals-centred-on-pin",
    Boolean(sandals && expected) &&
      close(sandals.left, expected.left) &&
      close(sandals.top, expected.top) &&
      close(sandals.width, expected.width) &&
      close(sandals.height, expected.height) &&
      sandals.y === 95 &&
      sandals.nw > 0,
    JSON.stringify({ sandals, expected }),
  );
  record(
    "desktop.row-shop-stays-primary",
    thumbs.some((row) => row.shopClass.includes("wide-btn-primary")),
    thumbs.map((row) => row.shopClass).join(" | "),
  );


  // Pin tap opens only the floating piece card. The Shop this look sheet opens from Shop.
  {
    async function layers(page) {
      return page.evaluate(() => ({
        card: Boolean(document.querySelector(".look-plate-piece")),
        sheets: document.querySelectorAll(".look-sheet").length,
        scrims: document.querySelectorAll(".look-sheet-scrim").length,
        hosts: document.querySelectorAll(".look-sheet-host").length,
        selectedRows: document.querySelectorAll(".look-sheet-row.is-on").length,
      }));
    }

    for (const viewport of [
      { name: "phone390", width: 390, height: 844 },
      { name: "tablet834", width: 834, height: 1194 },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openLook(page, "seed-sunday-coat");
      await page.locator(".look-plate .tag-pin").first().waitFor({ timeout: 12_000 });
      await dismissConsent(page);
      await page.locator(".look-plate .tag-pin").first().click();
      await page.locator(".look-plate-piece").waitFor({ state: "visible", timeout: 6_000 });
      const afterPin = await layers(page);
      record(
        `${viewport.name}.pin-opens-card-only`,
        afterPin.card && afterPin.sheets === 0 && afterPin.scrims === 0 && afterPin.hosts === 0,
        JSON.stringify(afterPin),
      );

      const cardText = await page.locator(".look-plate-piece").innerText();
      record(
        `${viewport.name}.card-has-no-price`,
        !/[€$£]/.test(cardText),
        cardText.replace(/\s+/g, " ").slice(0, 120),
      );

      if (viewport.name === "phone390") {
        await page.locator(".look-plate-piece").getByRole("button", { name: "Dismiss" }).click();
        await page.locator(".look-plate-piece").waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
        const idle = await layers(page);
        record(`${viewport.name}.card-close-returns-idle`, !idle.card && idle.sheets === 0, JSON.stringify(idle));
      }

      const shop = page.locator(".look-plate-shop").filter({ hasText: /^Shop$/ }).first();
      await shop.waitFor({ state: "visible", timeout: 6_000 });
      await shop.click();
      await page.locator(".look-sheet").waitFor({ state: "visible", timeout: 6_000 });
      const afterShop = await layers(page);
      record(
        `${viewport.name}.shop-button-opens-sheet`,
        afterShop.sheets === 1 && afterShop.scrims === 1,
        JSON.stringify(afterShop),
      );

      await page.locator(".look-plate .tag-pin").nth(1).evaluate((pin) => pin.click());
      await page.waitForTimeout(300);
      const afterSheetPin = await layers(page);
      record(
        `${viewport.name}.pin-with-sheet-open-no-extra-layer`,
        afterSheetPin.sheets === 1 && afterSheetPin.scrims === 1 && afterSheetPin.hosts === 1,
        JSON.stringify(afterSheetPin),
      );
      await page.keyboard.press("Escape");
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${origin}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
    await page.locator(".tag-pin").first().waitFor({ timeout: 12_000 });
    await waitForHydration(page, ".wide-look .tag-pin");
    await dismissConsent(page);
    await page.locator(".tag-pin").first().click();
    await page.locator(".wide-prow.is-on").waitFor({ timeout: 6_000 }).catch(() => {});
    const desktop = await page.evaluate(() => ({
      wide: document.querySelectorAll(".wide-look").length,
      rows: document.querySelectorAll(".wide-prow.is-on").length,
      card: document.querySelectorAll(".look-plate-piece").length,
      sheets: document.querySelectorAll(".look-sheet").length,
    }));
    // Desktop split layout is unchanged: the pin selects the right-panel row.
    // wide-look.tsx still opens its sheet on pin tap; this change does not touch it.
    record(
      "desktop.pin-selects-row",
      desktop.wide === 1 && desktop.rows === 1 && desktop.card === 0,
      JSON.stringify(desktop),
    );
  }


  // After consent is answered, the phone meta Shop sits between Echo and the description.
  // It keeps the same 0.5rem gap above and below.
  {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await prime(phone);
    const view = await phone.newPage();
    await view.goto(`${origin}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
    await view.locator(".look-plate .tag-pin").first().waitFor({ timeout: 12_000 });
    await waitForHydration(view, ".look-plate .tag-pin");
    const decline = view.locator('[data-consent-banner="look"] button', { hasText: "Decline" });
    if (await decline.count()) {
      await decline.first().click();
      await view.locator('[data-consent-banner="look"]').waitFor({ state: "detached", timeout: 8_000 }).catch(() => {});
    }
    await view.evaluate(() => {
      const plate = document.querySelector(".look-plate");
      if (plate) plate.scrollTop = plate.scrollHeight;
    });
    await view.waitForTimeout(300);
    const gaps = await view.evaluate(() => {
      const shop = [...document.querySelectorAll(".look-plate-meta .look-plate-shop")].find((el) => (el.textContent || "").trim() === "Shop");
      const echo = document.querySelector(".look-plate-echo");
      const geo = document.querySelector(".geo-summary");
      if (!shop || !echo || !geo) return { missing: true };
      const s = shop.getBoundingClientRect();
      return {
        inMeta: true,
        consentShop: shop.hasAttribute("data-consent-shop"),
        above: Math.round(s.top - echo.getBoundingClientRect().bottom),
        below: Math.round(geo.getBoundingClientRect().top - s.bottom),
        banner: Boolean(document.querySelector("[data-consent-banner]")),
      };
    });
    record(
      "phone390.meta-shop-gap-after-decline",
      !gaps.missing && !gaps.banner && !gaps.consentShop && Math.abs(gaps.above - 8) <= 1 && Math.abs(gaps.below - 8) <= 1,
      JSON.stringify(gaps),
    );

    await view.evaluate(() => {
      const plate = document.querySelector(".look-plate");
      if (plate) plate.scrollTop = 0;
    });
    await view.locator(".look-plate .tag-pin").first().click();
    const card = await view.locator(".look-plate-piece").waitFor({ state: "visible", timeout: 6_000 }).then(() => true).catch(() => false);
    const sheetsAfterPin = await view.locator(".look-sheet").count();
    record("phone390.pin-still-opens-card-only", card && sheetsAfterPin === 0, `card=${card} sheets=${sheetsAfterPin}`);
    await view.locator(".look-plate-piece").getByRole("button", { name: "Dismiss" }).click();
    await view.locator(".look-plate-piece").waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
    await view.locator(".look-plate-meta .look-plate-shop").filter({ hasText: /^Shop$/ }).click();
    const sheet = await view.locator(".look-sheet").waitFor({ state: "visible", timeout: 6_000 }).then(() => true).catch(() => false);
    record("phone390.meta-shop-opens-sheet", sheet);
    await phone.close();
  }


  // Report sign-in sheet: email field to Continue with email should match the 12px rhythm around OR.
  {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await prime(phone);
    const view = await phone.newPage();
    await view.goto(`${origin}/looks/seed-sunday-coat`, { waitUntil: "domcontentloaded" });
    await view.locator(".look-plate").waitFor({ timeout: 12_000 });
    await dismissConsent(view);
    await view.evaluate(() => {
      const plate = document.querySelector(".look-plate");
      if (plate) plate.scrollTop = plate.scrollHeight;
    });
    await view.getByRole("button", { name: "Report", exact: true }).click();
    await view.getByText("Sign in to report").waitFor({ timeout: 8_000 });
    await view.waitForTimeout(400);
    const gaps = await view.evaluate(() => {
      const sheet = document.querySelector(".account-sheet-modal");
      const input = sheet?.querySelector('input[type="email"]');
      const primary = [...(sheet?.querySelectorAll("button") || [])].find((el) => (el.textContent || "").trim() === "Continue with email");
      const label = [...(sheet?.querySelectorAll("label") || [])].find((el) => (el.textContent || "").trim() === "Email");
      const cancel = [...(sheet?.querySelectorAll("button") || [])].find((el) => (el.textContent || "").trim() === "Cancel");
      if (!input || !primary || !label || !cancel) return { missing: true };
      const gap = (a, b) => Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom);
      return {
        labelToInput: gap(label, input),
        inputToButton: gap(input, primary),
        buttonToCancel: gap(primary, cancel),
      };
    });
    record(
      "phone390.report-signin-input-button-gap",
      !gaps.missing && gaps.inputToButton === 12 && gaps.labelToInput === 8 && gaps.buttonToCancel === 8,
      JSON.stringify(gaps),
    );
    await phone.close();
  }

  await context.close();
} finally {
  await browser.close();
}

if (failed) process.exit(1);
