#!/usr/bin/env node
/**
 * Issue #244: exercise the real photo chooser and Create flow in iPhone-sized WebKit.
 * The keyboard is simulated: desktop Playwright WebKit cannot open the iOS keyboard.
 * Run with: node tests/e2e/create-phone-iphone.mjs [origin]
 */
import assert from "node:assert/strict";
import { randomFillSync } from "node:crypto";
import sharp from "sharp";
import { devices, webkit, chromium } from "playwright";
import {
  BOOT_SKIP_KEY,
  BROWSE_COACH_KEY,
  STYLE_GUIDE_KEY,
  clearUploadedDrafts,
  deleteUploadedLook,
  fillAdminLogin,
  finishPublish,
  resolveOrigin,
} from "./helpers.mjs";

const origin = resolveOrigin();
const width = 4000;
const height = 3000;
const pixels = randomFillSync(Buffer.alloc(width * height * 3));
const photo = await sharp(pixels, { raw: { width, height, channels: 3 } })
  .jpeg({ quality: 90 })
  .toBuffer();
const metadata = await sharp(photo).metadata();
assert.equal(metadata.width, width);
assert.equal(metadata.height, height);
assert.ok(
  photo.length > 5 * 1024 * 1024 && photo.length < 12 * 1024 * 1024,
  `fixture size ${photo.length}`,
);
console.log(`ok  iphone.fixture — ${metadata.width}x${metadata.height}, ${photo.length} bytes`);

const KEYBOARD_PX = 336;
const ACCESSORY_PX = 56;
const DETAILS_CLEARANCE = 120;

for (const browserType of [webkit, chromium]) {
  await runCreate(browserType);
}

async function runCreate(browserType) {
const engine = browserType.name();
const browser = await browserType.launch({
  headless: browserType.name() === "webkit" ? !process.env.DISPLAY : true,
});
const context = await browser.newContext({
  ...devices["iPhone 13"],
  viewport: { width: 390, height: 844 },
  locale: "en-GB",
});
await context.addInitScript(
  ([guide, coach, boot]) => {
    localStorage.setItem(guide, "done");
    localStorage.setItem(coach, "done");
    sessionStorage.setItem(boot, "done");
    const vv = Object.assign(new EventTarget(), {
      width: innerWidth,
      height: innerHeight,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
  },
  [STYLE_GUIDE_KEY, BROWSE_COACH_KEY, BOOT_SKIP_KEY],
);
const page = await context.newPage();
page.setDefaultTimeout(15_000);
let publishedId = "";

async function step(name) {
  await page.waitForFunction(
    (value) => document.querySelector(".look-studio")?.getAttribute("data-step") === value,
    name,
    { timeout: 15_000 },
  );
}

async function keyboardField(selector, offsetTop) {
  const field = page.locator(selector);
  assert.equal(await field.getAttribute("autocomplete"), "off");
  assert.ok(await field.getAttribute("inputmode"), `${selector} inputmode`);
  assert.ok(await field.getAttribute("enterkeyhint"), `${selector} enterkeyhint`);
  await page.evaluate(({ top, keyboard }) => {
    window.visualViewport.height = window.innerHeight - keyboard;
    window.visualViewport.offsetTop = top;
  }, { top: offsetTop, keyboard: KEYBOARD_PX });
  await field.focus();
  await page.evaluate(() => {
    window.visualViewport.dispatchEvent(new Event("resize"));
    window.visualViewport.dispatchEvent(new Event("scroll"));
  });
  const probe = { sel: selector, accessory: ACCESSORY_PX, detailsClearance: DETAILS_CLEARANCE };
  try {
    await page.waitForFunction(fieldClearsAccessory, probe, { timeout: 5_000 });
  } catch (error) {
    console.error(`fail iphone.keyboard ${engine} ${selector}`, await page.evaluate(keyboardDump, selector));
    throw error;
  }
  await page.evaluate(({ keyboard }) => {
    window.visualViewport.height = window.innerHeight - keyboard - 8;
    window.visualViewport.dispatchEvent(new Event("resize"));
    window.visualViewport.dispatchEvent(new Event("scroll"));
  }, { keyboard: KEYBOARD_PX });
  try {
    await page.waitForFunction(fieldClearsAccessory, probe, { timeout: 5_000 });
  } catch (error) {
    console.error(`fail iphone.keyboard.resize ${engine} ${selector}`, await page.evaluate(keyboardDump, selector));
    throw error;
  }
  console.log(`ok  iphone.keyboard ${engine} ${selector} offset=${offsetTop}`);
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.visualViewport.height = innerHeight;
    window.visualViewport.offsetTop = 0;
    window.visualViewport.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
  });
}

function fieldClearsAccessory({ sel, accessory, detailsClearance }) {
  const field = document.querySelector(sel);
  if (!field || document.activeElement !== field) return false;
  const piece = field.closest(".create-piece");
  const f = field.getBoundingClientRect();
  const vv = window.visualViewport;
  const visible = vv.offsetTop + vv.height;
  const safe = visible - accessory;
  const hit = (x, y) => document.elementsFromPoint(x, y)[0] === field;
  if (piece) {
    const card = piece.getBoundingClientRect();
    const dock = piece.querySelector("[data-kb-dock]");
    const done = dock?.querySelector("button");
    if (!dock || !done) return false;
    const d = dock.getBoundingClientRect();
    const doneBox = done.getBoundingClientRect();
    return (
      doneBox.bottom <= safe + 1 &&
      f.bottom <= safe + 1 &&
      f.top >= card.top - 1 &&
      f.bottom <= card.bottom + 1 &&
      f.bottom <= d.top + 1 &&
      d.bottom <= card.bottom + 1 &&
      card.bottom <= visible + 1 &&
      getComputedStyle(dock).position !== "fixed" &&
      hit(f.left + 12, f.top + Math.min(12, f.height / 2)) &&
      hit(f.right - 12, f.bottom - Math.min(12, f.height / 2))
    );
  }
  const root = field.closest("[data-kb-root]");
  const dock = root?.querySelector("[data-kb-dock]");
  const scroller = root?.querySelector(".create-details");
  if (!dock || !scroller) return false;
  const d = dock.getBoundingClientRect();
  const pad = Number.parseFloat(getComputedStyle(scroller).paddingBottom);
  const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  return (
    Math.abs(d.bottom - visible) <= 2 &&
    f.top >= vv.offsetTop - 1 &&
    f.bottom <= visible - detailsClearance + 1 &&
    f.bottom <= safe + 1 &&
    f.bottom <= d.top - 15 &&
    pad + 1 >= inset + detailsClearance &&
    hit(f.left + 12, f.top + 12) &&
    hit(f.right - 12, f.bottom - 12)
  );
}

function keyboardDump(sel) {
  const field = document.querySelector(sel);
  const piece = field?.closest(".create-piece");
  const dock = (piece || field?.closest("[data-kb-root]"))?.querySelector("[data-kb-dock]");
  const done = dock?.querySelector("button");
  const scroller = document.querySelector(".create-details");
  const vv = window.visualViewport;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) };
  };
  return {
    active: document.activeElement?.id || document.activeElement?.className || null,
    chrome: document.documentElement.dataset.chrome,
    vv: vv && { height: vv.height, offsetTop: vv.offsetTop, visible: vv.offsetTop + vv.height },
    field: box(field),
    dock: box(dock),
    done: box(done),
    card: box(piece),
    pad: scroller ? getComputedStyle(scroller).paddingBottom : null,
    photo: box(document.querySelector(".create-details-photo")),
    kb: field?.closest("[data-kb-root]")?.dataset.kb || null,
  };
}

async function canvasState(selector, expectedCrop, pinCount) {
  await page.waitForFunction((sel) => {
    const canvas = document.querySelector(sel);
    const img = canvas?.querySelector("img");
    return img?.complete && img.naturalWidth > 0 && canvas.dataset.visibleCrop !== "null";
  }, selector);
  const state = await page.locator(selector).evaluate((canvas) => {
    const img = canvas.querySelector("img");
    const frame = canvas.getBoundingClientRect();
    const image = img.getBoundingClientRect();
    const pin = canvas.querySelector("[data-tag-pin]");
    const p = pin?.getBoundingClientRect();
    return {
      crop: JSON.parse(canvas.dataset.crop),
      visible: JSON.parse(canvas.dataset.visibleCrop),
      frame: { left: frame.left, top: frame.top, width: frame.width, height: frame.height },
      image: { left: image.left, top: image.top, width: image.width, height: image.height },
      pins: canvas.querySelectorAll("[data-tag-pin]").length,
      pin: pin && {
        x: Number(pin.dataset.imageX),
        y: Number(pin.dataset.imageY),
        cx: p.left + p.width / 2,
        cy: p.top + p.height / 2,
      },
    };
  });
  assert.equal(state.pins, pinCount, `${selector} pin count`);
  for (const key of ["x", "y", "w", "h"]) {
    assert.ok(Math.abs(state.crop[key] - expectedCrop[key]) < 0.0001, `${selector} crop ${key}`);
  }
  const { frame, image, visible, pin } = state;
  for (const [actual, expected] of [
    [image.width, frame.width / visible.w],
    [image.height, frame.height / visible.h],
    [image.left, frame.left - visible.x * image.width],
    [image.top, frame.top - visible.y * image.height],
  ])
    assert.ok(
      Math.abs(actual - expected) < 2,
      `${selector} image geometry ${actual} != ${expected}`,
    );
  if (pin) {
    assert.ok(
      Math.abs(pin.cx - (frame.left + ((pin.x / 100 - visible.x) / visible.w) * frame.width)) < 2,
    );
    assert.ok(
      Math.abs(pin.cy - (frame.top + ((pin.y / 100 - visible.y) / visible.h) * frame.height)) < 2,
    );
  }
  console.log(`ok  iphone.crop ${selector} pins=${pinCount}`);
  return state;
}

try {
  const signedIn = Boolean(process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim());
  if (signedIn) {
    await fillAdminLogin(page, origin);
    await page.getByTestId("admin-pages").waitFor({ timeout: 20_000 });
  }
  await page.goto(`${origin}/create`, { waitUntil: "domcontentloaded" });
  await page.locator(".look-studio[data-hydrated='true']").waitFor();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Choose photo" }).click(),
  ]);
  await chooser.setFiles({ name: "iphone-large.jpg", mimeType: "image/jpeg", buffer: photo });
  await step("crop");
  await page.locator(".crop-frame").waitFor({ timeout: 30_000 });
  const image = await page.locator(".crop-frame-image").evaluate((img) => ({
    width: img.naturalWidth,
    height: img.naturalHeight,
    srcLength: img.currentSrc.length,
    isDataUrl: img.currentSrc.startsWith("data:image/"),
  }));
  assert.ok(image.width > 0 && image.height > 0 && Math.max(image.width, image.height) <= 2048);
  assert.ok(Math.abs(image.width / image.height - width / height) < 0.01);
  assert.ok(image.isDataUrl && image.srcLength < 3 * 1024 * 1024, JSON.stringify(image));
  const initialCrop = JSON.parse(await page.locator(".crop-frame").getAttribute("data-crop"));
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  if (await zoomIn.isEnabled()) await zoomIn.click();
  await page.locator(".crop-frame").focus();
  await page.keyboard.press("ArrowRight");
  const crop = JSON.parse(await page.locator(".crop-frame").getAttribute("data-crop"));
  assert.notDeepEqual(crop, initialCrop, "crop adjustment did not apply");
  await page.getByRole("button", { name: "Use photo" }).click();
  await step("pins");
  await canvasState(".create-plate-canvas", crop, 0);

  await page.locator(".create-pin-actions").getByRole("button", { name: "Done" }).click();
  await step("details");
  await canvasState(".create-details-photo .create-plate-canvas", crop, 0);
  await page.getByRole("button", { name: "Back" }).click();
  await step("pins");
  await page.getByRole("button", { name: "Add pin" }).click();
  await step("piece");
  await page.getByRole("dialog", { name: "Edit piece" }).waitFor();
  for (const top of [0, 120]) {
    for (const selector of [
      ".create-piece-name",
      ".create-piece-retailer",
      '.create-piece-link[aria-label="Link"]',
    ]) {
      await keyboardField(selector, top);
    }
  }
  await page.locator(".create-piece-name").fill("Coat");
  await page.locator(".create-piece-retailer").fill("Zara");
  await page.locator(".create-piece").getByRole("button", { name: "Done" }).click();
  await step("pins");
  const pin = await canvasState(".create-plate-canvas", crop, 1);
  await page.locator(".create-pin-actions").getByRole("button", { name: "Done" }).click();
  await step("details");
  const details = await canvasState(".create-details-photo .create-plate-canvas", crop, 1);
  assert.deepEqual([details.pin.x, details.pin.y], [pin.pin.x, pin.pin.y]);
  for (const top of [0, 120]) {
    await keyboardField("#create-title", top);
    await keyboardField("#create-caption", top);
  }
  await page.locator("#create-title").fill("iPhone test look");
  await page.locator("#create-caption").fill("A large photo and one pin");
  await page.getByRole("button", { name: "Continue" }).click();
  await step("publish");
  const ready = await canvasState(".create-ready-photo .create-plate-canvas", crop, 1);
  assert.deepEqual([ready.pin.x, ready.pin.y], [pin.pin.x, pin.pin.y]);
  for (const key of ["x", "y", "w", "h"]) {
    assert.ok(
      Math.abs(details.visible[key] - ready.visible[key]) < 0.002,
      `details and ready visible crop ${key} differs: ${JSON.stringify({ details: details.visible, ready: ready.visible })}`,
    );
  }
  console.log("ok  iphone.crop details and ready visible crops agree");
  if (signedIn) {
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    // A fresh admin has no profile yet, so the first publish asks for a username.
    await finishPublish(page, 60_000);
    publishedId = new URL(page.url()).pathname.split("/").pop();
    assert.ok(publishedId && !publishedId.startsWith("seed-"));
    const result = await page.evaluate(async (id) => {
      const response = await fetch(`/api/v1/looks/${encodeURIComponent(id)}`);
      return { status: response.status, body: await response.json() };
    }, publishedId);
    assert.equal(result.status, 200);
    assert.equal(result.body.title, "iPhone test look");
    assert.equal(result.body.tags.length, 1);
    assert.equal(result.body.tags[0].name, "Coat");
    for (const key of ["x", "y", "w", "h"]) {
      assert.ok(Math.abs(result.body.crop[key] - crop[key]) < 0.0001);
    }
    console.log("ok  iphone.publish — saved crop and pin verified");
  } else if (
    await page.getByText("Publishing and saving need an account", { exact: false }).isVisible()
  ) {
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByRole("dialog", { name: "Sign in to publish" }).waitFor();
    console.log(
      "skip  iphone.publish — guest account gate; set ADMIN_BOOTSTRAP_PASSWORD to publish",
    );
  } else {
    console.log("skip  iphone.publish — no guest gate; avoiding persistent server data");
  }
} finally {
  try {
    if (publishedId) await deleteUploadedLook(page, publishedId);
    else await clearUploadedDrafts(page);
  } finally {
    await context.close();
    await browser.close();
  }
}
}
