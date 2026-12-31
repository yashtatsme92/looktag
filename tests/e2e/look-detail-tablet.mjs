#!/usr/bin/env node
/**
 * Tablet look detail (#127): Back and Save · Echo · Share sit on the photo,
 * the bottom bar is Shop only. Desktop keeps the panel hangtag row with
 * nothing below the split at rest. Phone look detail stays on the plate.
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

async function dismissConsent(page) {
  const decline = page.locator("[data-consent-banner] button").filter({ hasText: /^(Decline|Opt out)$/ });
  if (await decline.count()) {
    await decline.first().click();
    await page.locator("[data-consent-banner]").first().waitFor({ state: "detached", timeout: 8_000 }).catch(() => {});
  }
}

async function openLook(page) {
  await page.goto(`${origin}${LOOK}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.locator(".tag-pin, .pin-more").first().waitFor({ timeout: 20_000 });
  await dismissConsent(page);
}

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  await prime(context);
  const page = await context.newPage();

  await page.setViewportSize({ width: 834, height: 1194 });
  await openLook(page);
  await page.locator(".look-plate").waitFor({ timeout: 12_000 });
  const tablet = await page.evaluate(() => {
    const photo = document.querySelector(".look-plate-stage") || document.querySelector(".look-plate-canvas");
    const photoBox = photo?.getBoundingClientRect();
    const back = document.querySelector(".look-plate-bar button[aria-label='Back']");
    const save = document.querySelector(".look-plate-bar button[aria-label='Save'], .look-plate-bar button[aria-label='Saved']");
    const echo = document.querySelector(".look-plate-bar button[aria-label='Echo']");
    const share = document.querySelector(".look-plate-bar button[aria-label='Share']");
    const dock = document.querySelector(".look-plate-dock");
    const dockButtons = dock ? [...dock.querySelectorAll("button")] : [];
    const onPhoto = (el) => {
      if (!el || !photoBox) return false;
      const rect = el.getBoundingClientRect();
      return rect.top >= photoBox.top - 1 && rect.bottom <= photoBox.bottom + 1 && rect.left >= photoBox.left - 1 && rect.right <= photoBox.right + 1;
    };
    return {
      plate: Boolean(document.querySelector(".look-plate")),
      wide: Boolean(document.querySelector(".wide-look")),
      photo: photoBox ? { left: photoBox.left, right: photoBox.right, width: photoBox.width, radius: getComputedStyle(photo).borderRadius } : null,
      back: back
        ? {
            ...{
              width: Math.round(back.getBoundingClientRect().width),
              height: Math.round(back.getBoundingClientRect().height),
              radius: getComputedStyle(back).borderRadius,
              text: (back.textContent || "").replace(/\s+/g, " ").trim(),
            },
            onPhoto: onPhoto(back),
          }
        : null,
      save: save ? { width: Math.round(save.getBoundingClientRect().width), height: Math.round(save.getBoundingClientRect().height), radius: getComputedStyle(save).borderRadius, onPhoto: onPhoto(save) } : null,
      echo: echo
        ? {
            width: Math.round(echo.getBoundingClientRect().width),
            height: Math.round(echo.getBoundingClientRect().height),
            radius: getComputedStyle(echo).borderRadius,
            text: (echo.textContent || "").replace(/\s+/g, " ").trim(),
            onPhoto: onPhoto(echo),
          }
        : null,
      share: share ? { width: Math.round(share.getBoundingClientRect().width), height: Math.round(share.getBoundingClientRect().height), radius: getComputedStyle(share).borderRadius, onPhoto: onPhoto(share) } : null,
      dockCount: dockButtons.length,
      dockText: dockButtons.map((button) => (button.textContent || "").trim()).join("|"),
      echoInDock: Boolean(dock?.querySelector(".look-plate-echo, button[aria-label='Echo']")),
      prices: /[€$£]|\bcheapest\b/i.test(document.body.innerText),
    };
  });

  record("834.plate", tablet.plate && !tablet.wide, JSON.stringify({ plate: tablet.plate, wide: tablet.wide }));
  record(
    "834.photo-inset",
    Boolean(tablet.photo) && Math.abs(tablet.photo.left - 24) <= 2 && Math.abs(834 - tablet.photo.right - 24) <= 2 && tablet.photo.radius.startsWith("16"),
    JSON.stringify(tablet.photo),
  );
  record(
    "834.back-labelled",
    Boolean(tablet.back) && tablet.back.onPhoto && tablet.back.height === 44 && tablet.back.radius.startsWith("12") && /Back/.test(tablet.back.text),
    JSON.stringify(tablet.back),
  );
  for (const key of ["save", "echo", "share"]) {
    const control = tablet[key];
    record(
      `834.${key}-ghost`,
      Boolean(control) && control.onPhoto && control.width === 44 && control.height === 44 && String(control.radius).startsWith("12"),
      JSON.stringify(control),
    );
  }
  record("834.echo-icon-only", Boolean(tablet.echo) && tablet.echo.text === "", JSON.stringify(tablet.echo));
  record(
    "834.shop-only-bar",
    tablet.dockCount === 1 && tablet.dockText === "Shop" && !tablet.echoInDock,
    JSON.stringify({ count: tablet.dockCount, text: tablet.dockText, echoInDock: tablet.echoInDock }),
  );
  record("834.no-price-or-cheapest", tablet.prices === false);

  await page.evaluate(() => {
    const pin = document.querySelector(".look-plate .tag-pin");
    const share = document.querySelector(".look-plate-bar button[aria-label='Share']");
    const photo = document.querySelector(".look-plate-canvas, .look-plate-stage");
    if (!(pin instanceof HTMLElement) || !share || !photo) return;
    const photoBox = photo.getBoundingClientRect();
    const shareBox = share.getBoundingClientRect();
    pin.style.left = `${((shareBox.left + shareBox.width / 2 - photoBox.left) / photoBox.width) * 100}%`;
    pin.style.top = `${((shareBox.top + shareBox.height / 2 - photoBox.top) / photoBox.height) * 100}%`;
  });
  const pinHit = await page.evaluate(() => {
    const row = document.querySelector(".look-plate-bar-actions")?.getBoundingClientRect();
    const pin = document.querySelector(".look-plate .tag-pin");
    if (!pin || !row) return null;
    const rect = pin.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return {
      underRow: y <= row.bottom + 8 && y >= row.top - 8,
      tag: hit?.closest(".tag-pin") === pin,
      x,
      y,
    };
  });
  if (pinHit) {
    await page.mouse.click(pinHit.x, pinHit.y);
    const card = page.locator(".look-plate-piece");
    const opened = await card.waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false);
    const sheets = await page.locator(".look-sheet").count();
    record("834.pin-under-row-opens", opened && sheets === 0 && pinHit.tag && pinHit.underRow, JSON.stringify({ ...pinHit, sheets }));
    if (opened) await page.keyboard.press("Escape");
  } else {
    record("834.pin-under-row-opens", false, "no pin");
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  const motion = await page.locator(".look-plate-bar .look-plate-glass").first().evaluate((el) => getComputedStyle(el).animationName);
  record("834.reduced-motion", motion === "none", motion);
  await page.emulateMedia({ reducedMotion: "no-preference" });

  for (const viewport of [
    { name: "1024", width: 1024, height: 768 },
    { name: "1112", width: 1112, height: 834 },
  ]) {
    await page.setViewportSize(viewport);
    await openLook(page);
    const leak = await page.evaluate(() => ({
      plate: Boolean(document.querySelector(".look-plate")),
      dock: Boolean(document.querySelector(".look-plate-dock")),
      split: Boolean(document.querySelector(".wide-split")),
    }));
    record(`${viewport.name}.no-tablet-row`, !leak.plate && !leak.dock && leak.split, JSON.stringify(leak));
  }

  for (const viewport of [
    { name: "1194", width: 1194, height: 834 },
    { name: "1280", width: 1280, height: 800 },
    { name: "1440", width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await openLook(page);
    await page.locator(".wide-split").waitFor({ timeout: 12_000 });
    const desk = await page.evaluate(() => {
      const split = document.querySelector(".wide-split");
      const splitBottom = split?.getBoundingClientRect().bottom ?? 0;
      const below = [...document.querySelectorAll(".wide-look *")].filter((el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || rect.height < 2) return false;
        return rect.top >= splitBottom - 1 && !el.closest(".wide-split") && !el.closest(".look-sheet") && !el.closest("[data-echo-lane]");
      });
      const acts = document.querySelector(".wide-acts");
      const labels = acts
        ? [...acts.querySelectorAll("button")].map((button) => (button.getAttribute("aria-label") || button.textContent || "").replace(/\s+/g, " ").trim())
        : [];
      return {
        below: below.map((el) => el.className).slice(0, 6),
        labels,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        echoLane: Boolean(document.querySelector("[data-echo-lane]")),
        moreLike: /More like this look/.test(document.body.innerText),
        prices: /[€$£]|\bcheapest\b/i.test(document.querySelector(".wide-panel")?.innerText || ""),
      };
    });
    record(`${viewport.name}.nothing-below-split`, desk.below.length === 0 && !desk.echoLane && !desk.moreLike, JSON.stringify(desk));
    record(
      `${viewport.name}.panel-row`,
      desk.labels.some((label) => /^Save/.test(label)) && desk.labels.includes("Echo") && desk.labels.includes("Share"),
      desk.labels.join("|"),
    );
    record(`${viewport.name}.no-x-scroll`, desk.overflow <= 1, String(desk.overflow));
    record(`${viewport.name}.no-price-or-cheapest`, desk.prices === false);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await openLook(page);
  await page.locator(".look-plate").waitFor({ timeout: 12_000 });
  const phone = await page.evaluate(() => {
    const back = document.querySelector(".look-plate-bar button[aria-label='Back']");
    const echo = document.querySelector(".look-plate-echo");
    const shop = document.querySelector(".look-plate-shop");
    return {
      backText: (back?.textContent || "").replace(/\s+/g, " ").trim(),
      backW: back ? Math.round(back.getBoundingClientRect().width) : 0,
      echoText: (echo?.textContent || "").replace(/\s+/g, " ").trim(),
      shop: Boolean(shop),
      dock: Boolean(document.querySelector(".look-plate-dock")),
      saveLook: Boolean(document.querySelector("button[aria-label='Save look'], button[aria-label='Remove saved look']")),
    };
  });
  record(
    "390.phone-unchanged",
    phone.backText === "" && phone.backW === 44 && phone.echoText === "Echo" && phone.shop && !phone.dock && phone.saveLook,
    JSON.stringify(phone),
  );

  await context.close();
} finally {
  await browser.close();
}

if (failed) process.exit(1);
