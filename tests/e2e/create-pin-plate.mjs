#!/usr/bin/env node
/**
 * Create pin plate (#117): whole cropped photo is tappable at 390 and 834,
 * Add pin lands at the visible centre, and pins stay locked until the image loads.
 */
import { chromium } from "playwright";
import { CREATE_DRAFT_KEY } from "../../src/lib/looks/create-draft.ts";
import { resolveOrigin, clearUploadedDrafts, withPage } from "./helpers.mjs";

const origin = resolveOrigin();
let failed = false;

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const TARGETS = [
  [25, 15],
  [70, 40],
  [40, 75],
  [85, 92],
];

function draft(imageSrc) {
  return {
    id: "create-pin-plate-draft",
    userId: "",
    title: "Pin plate",
    caption: "",
    creator: "You",
    imageSrc,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    createdAt: 1,
    updatedAt: 1,
    tags: [],
  };
}

async function makeCrosshairPhoto(page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#d8cfc4";
    ctx.fillRect(0, 0, 900, 1200);
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 3;
    for (const [px, py] of [
      [25, 15],
      [70, 40],
      [40, 75],
      [85, 92],
      [50, 50],
    ]) {
      const x = (px / 100) * 900;
      const y = (py / 100) * 1200;
      ctx.beginPath();
      ctx.moveTo(x - 18, y);
      ctx.lineTo(x + 18, y);
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x, y + 18);
      ctx.stroke();
    }
    return canvas.toDataURL("image/jpeg", 0.92);
  });
}

async function openPins(page, imageSrc) {
  await page.addInitScript(
    ([key, raw]) => {
      try {
        sessionStorage.setItem(key, raw);
      } catch {
        /* private mode */
      }
    },
    [CREATE_DRAFT_KEY, JSON.stringify(draft(imageSrc))],
  );
  await page.goto(`${origin}/create`, { waitUntil: "domcontentloaded" });
  await page.locator(".look-studio[data-hydrated='true']").waitFor({ timeout: 10_000 });
  if ((await page.locator(".look-studio").getAttribute("data-step")) === "crop") {
    await page.locator(".crop-frame").waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: "Skip" }).click();
  }
  await page.waitForFunction(
    () => document.querySelector(".look-studio")?.getAttribute("data-step") === "pins",
    null,
    { timeout: 8_000 },
  );
}

async function waitForPhoto(page) {
  await page.waitForFunction(() => {
    const plate = document.querySelector(".create-plate");
    const canvas = document.querySelector(".create-plate-canvas");
    const img = canvas?.querySelector("img");
    return (
      plate?.getAttribute("data-photo-ready") === "true" &&
      img?.complete &&
      img.naturalWidth > 0 &&
      canvas?.dataset.visibleCrop &&
      canvas.dataset.visibleCrop !== "null"
    );
  });
  await page.waitForFunction(() => {
    // The piece card makes the plate taller and changes data-visible-crop. Right after
    // Done, data-step is already "pins" while the card is still closing, so a stable
    // height alone can still be the piece-step layout. Wait until the card is gone.
    if (document.querySelector(".look-studio")?.getAttribute("data-step") !== "pins") return false;
    if (document.querySelector(".create-piece")) return false;
    // Mirrors visibleCrop() in src/lib/looks/crop.ts for the plate's current box.
    function cropMatchesBox(canvas) {
      const img = canvas.querySelector("img");
      const rect = canvas.getBoundingClientRect();
      const raw = canvas.dataset.visibleCrop;
      if (!img || !img.naturalWidth || !img.naturalHeight || !raw || raw === "null") return false;
      if (!(rect.width > 0 && rect.height > 0)) return false;
      let stored = { x: 0, y: 0, w: 1, h: 1 };
      try {
        if (canvas.dataset.crop) stored = JSON.parse(canvas.dataset.crop);
      } catch {
        return false;
      }
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const ratio = (rect.width / rect.height) * (ih / iw);
      let w = stored.h * ratio;
      let h = stored.h;
      if (w > 1) {
        w = 1;
        h = w / ratio;
      }
      if (h > 1) {
        h = 1;
        w = h * ratio;
      }
      w = Math.min(1, Math.max(Number.EPSILON, w));
      h = Math.min(1, Math.max(Number.EPSILON, h));
      const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      const x = clamp(stored.x + stored.w / 2 - w / 2, 0, 1 - w);
      const y = clamp(stored.y + stored.h / 2 - h / 2, 0, 1 - h);
      let published;
      try {
        published = JSON.parse(raw);
      } catch {
        return false;
      }
      const eps = 1e-4;
      return (
        Math.abs(published.x - x) < eps &&
        Math.abs(published.y - y) < eps &&
        Math.abs(published.w - w) < eps &&
        Math.abs(published.h - h) < eps
      );
    }
    const canvas = document.querySelector(".create-plate-canvas");
    const height = canvas?.getBoundingClientRect().height ?? 0;
    const previous = Number(canvas?.dataset.e2eHeight || 0);
    if (canvas) canvas.dataset.e2eHeight = String(height);
    if (!(height > 0 && previous > 0 && Math.abs(previous - height) < 0.5)) return false;
    // data-visible-crop is recomputed from the plate size after ResizeObserver fires, so it
    // can still describe the taller piece-step plate for a frame or two after the card closes
    // and the height has settled. Only treat the plate as settled once the published crop
    // matches the crop for the plate's current box.
    return Boolean(canvas) && cropMatchesBox(canvas);
  });
}

async function plateMetrics(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector(".create-plate-canvas");
    const dock = document.querySelector(".create-pin-dock");
    const header = document.querySelector(".create-plate-bar");
    const add = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Add pin"));
    const done = [...document.querySelectorAll(".create-pin-actions button")].find(
      (b) => b.textContent?.trim() === "Done",
    );
    const find = document.querySelector(".create-find");
    const frame = canvas.getBoundingClientRect();
    const dockBox = dock.getBoundingClientRect();
    const headerBox = header.getBoundingClientRect();
    const visible = JSON.parse(canvas.dataset.visibleCrop);
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const hits = [
      [0.25, 0.15],
      [0.7, 0.4],
      [0.4, 0.75],
      [0.85, 0.92],
      [0.5, 0.5],
      [0.02, 0.02],
      [0.98, 0.98],
    ].map(([fx, fy]) => {
      const x = frame.left + fx * frame.width;
      const y = frame.top + fy * frame.height;
      const top = document.elementFromPoint(x, y);
      return {
        fx,
        fy,
        tag: top?.closest?.(".create-plate-canvas") ? "canvas" : top?.tagName,
        overlay: Boolean(top?.closest?.(".create-pin-dock, .create-pin-actions, .create-find")),
      };
    });
    return {
      canvas: { top: frame.top, bottom: frame.bottom, height: frame.height, width: frame.width },
      dockTop: dockBox.top,
      headerBottom: headerBox.bottom,
      addH: add?.getBoundingClientRect().height ?? 0,
      doneH: done?.getBoundingClientRect().height ?? 0,
      findH: find?.getBoundingClientRect().height ?? 0,
      visible,
      overflow,
      hits,
      tabBar: document.querySelectorAll(".tab-bar").length,
    };
  });
}

async function tapVisible(page, vx, vy) {
  const box = await page.locator(".create-plate-canvas").boundingBox();
  await page.mouse.click(box.x + (vx / 100) * box.width, box.y + (vy / 100) * box.height);
}

async function keepPin(page, name) {
  await page.locator(".create-piece").waitFor({ timeout: 5_000 });
  const pin = await page.locator("[data-tag-pin]").last().evaluate((el) => ({
    x: Number(el.dataset.imageX),
    y: Number(el.dataset.imageY),
  }));
  await page.locator(".create-piece-name").fill(name);
  await page.locator(".create-piece").getByRole("button", { name: "Done" }).click();
  await page.waitForFunction(
    () => document.querySelector(".look-studio")?.getAttribute("data-step") === "pins",
  );
  return pin;
}

function expectedImagePoint(visible, vx, vy) {
  return {
    x: (visible.x + (vx / 100) * visible.w) * 100,
    y: (visible.y + (vy / 100) * visible.h) * 100,
  };
}

function near(actual, expected, tol = 1) {
  return Math.abs(actual - expected) <= tol;
}

async function runPlacement(page, tag) {
  await waitForPhoto(page);
  const metrics = await plateMetrics(page);
  record(
    `create-pin-plate.controls-below-photo${tag}`,
    metrics.canvas.bottom <= metrics.dockTop + 1 && metrics.canvas.top >= metrics.headerBottom - 1,
    JSON.stringify({ canvas: metrics.canvas, dockTop: metrics.dockTop, headerBottom: metrics.headerBottom }),
  );
  record(
    `create-pin-plate.photo-uncovered${tag}`,
    metrics.hits.every((hit) => hit.tag === "canvas" && !hit.overlay),
    JSON.stringify(metrics.hits),
  );
  record(`create-pin-plate.touch-44${tag}`, metrics.addH >= 44 && metrics.doneH >= 44 && metrics.findH >= 44);
  record(`create-pin-plate.no-overflow${tag}`, !metrics.overflow);
  record(`create-pin-plate.no-tab-bar${tag}`, metrics.tabBar === 0);

  const placed = [];
  for (const [vx, vy] of TARGETS) {
    await waitForPhoto(page);
    const visible = JSON.parse(await page.locator(".create-plate-canvas").getAttribute("data-visible-crop"));
    await tapVisible(page, vx, vy);
    const pin = await keepPin(page, `Piece ${vx}-${vy}`);
    const expected = expectedImagePoint(visible, vx, vy);
    placed.push(pin);
    record(
      `create-pin-plate.tap-${vx}-${vy}${tag}`,
      near(pin.x, expected.x) && near(pin.y, expected.y),
      JSON.stringify({ pin, expected }),
    );
  }
  const pinCount = await page.locator("[data-tag-pin]").count();
  record(`create-pin-plate.no-stray-pins${tag}`, pinCount === TARGETS.length, String(pinCount));

  await waitForPhoto(page);
  const visibleNow = JSON.parse(await page.locator(".create-plate-canvas").getAttribute("data-visible-crop"));
  await page.getByRole("button", { name: "Add pin" }).click();
  const centrePin = await keepPin(page, "Centre");
  const centre = expectedImagePoint(visibleNow, 50, 50);
  record(
    `create-pin-plate.add-pin-centre${tag}`,
    near(centrePin.x, centre.x) && near(centrePin.y, centre.y),
    JSON.stringify({ centrePin, centre }),
  );
}

async function runLoadGate(page, tag) {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/looks/sunday-coat.webp", async (route) => {
    await held;
    await route.continue();
  });
  await openPins(page, "/looks/sunday-coat.webp");
  await page.locator(".create-plate").waitFor();
  const locked = await page.evaluate(() => {
    const plate = document.querySelector(".create-plate");
    const add = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Add pin"));
    const find = document.querySelector(".create-find");
    const canvas = document.querySelector(".create-plate-canvas");
    return {
      busy: plate?.getAttribute("aria-busy") === "true",
      ready: plate?.getAttribute("data-photo-ready"),
      addDisabled: Boolean(add?.disabled),
      findDisabled: Boolean(find?.disabled),
      loading: Boolean(document.body.innerText.includes("Loading photo")),
      canvasBusy: canvas?.getAttribute("aria-busy") === "true",
      pins: document.querySelectorAll("[data-tag-pin]").length,
    };
  });
  record(
    `create-pin-plate.load-locked${tag}`,
    locked.busy && locked.ready === "false" && locked.addDisabled && locked.findDisabled && locked.loading,
    JSON.stringify(locked),
  );
  const box = await page.locator(".create-plate-canvas").boundingBox();
  if (box) await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.getByRole("button", { name: "Add pin" }).click({ force: true }).catch(() => undefined);
  const pinsWhileLocked = await page.locator("[data-tag-pin]").count();
  record(`create-pin-plate.load-tap-ignored${tag}`, pinsWhileLocked === 0, String(pinsWhileLocked));

  release();
  await waitForPhoto(page);
  const unlocked = await page.evaluate(() => {
    const add = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Add pin"));
    return {
      ready: document.querySelector(".create-plate")?.getAttribute("data-photo-ready"),
      addDisabled: Boolean(add?.disabled),
    };
  });
  record(
    `create-pin-plate.load-unlocked${tag}`,
    unlocked.ready === "true" && !unlocked.addDisabled,
    JSON.stringify(unlocked),
  );
  await page.getByRole("button", { name: "Add pin" }).click();
  await page.locator(".create-piece").waitFor({ timeout: 5_000 });
  record(`create-pin-plate.load-add-works${tag}`, (await page.locator("[data-tag-pin]").count()) === 1);
  await clearUploadedDrafts(page);
}

const browser = await chromium.launch();
try {
  for (const viewport of [
    { width: 390, height: 844, tag: "@390" },
    { width: 834, height: 1112, tag: "@834" },
  ]) {
    await withPage(
      browser,
      origin,
      async (page) => {
        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        const photo = await makeCrosshairPhoto(page);
        await openPins(page, photo);
        await runPlacement(page, viewport.tag);
        await clearUploadedDrafts(page);
      },
      `create-pin-plate${viewport.tag}`,
      { viewport: { width: viewport.width, height: viewport.height } },
    );
    await withPage(
      browser,
      origin,
      async (page) => {
        await runLoadGate(page, viewport.tag);
      },
      `create-pin-plate-load${viewport.tag}`,
      { viewport: { width: viewport.width, height: viewport.height } },
    );
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
