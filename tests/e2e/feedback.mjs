#!/usr/bin/env node
/**
 * Issue #251: Send feedback from You and the desktop footer.
 * Guests and signed-in people, rate limit, honeypot, and the iPhone keyboard.
 */
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { resolveAdminCredentials, resolveOrigin } from "./helpers.mjs";

const origin = resolveOrigin();
const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
let failed = false;

function record(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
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

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.routeReady === "true", null, {
    timeout: 45_000,
  });
}

async function gotoPath(page, path) {
  await page.goto(`${origin}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await ready(page);
}

async function outbox(page) {
  return page.evaluate(async () => {
    const res = await fetch("/api/v1/feedback/outbox", { credentials: "same-origin" });
    return { status: res.status, body: await res.json() };
  });
}

async function clearOutbox(page) {
  await page.evaluate(async () => {
    await fetch("/api/v1/feedback/outbox", { method: "DELETE", credentials: "same-origin" });
  });
}

async function signInAdmin(page) {
  const { email, password } = resolveAdminCredentials();
  const typed = email.toLowerCase() === "hello@thelooktag.com" ? "admin" : email;
  await page.locator("#creator-email").fill(typed);
  await page.locator("#creator-password").fill(password);
  await page.locator("form").getByRole("button", { name: "Sign in with email" }).click();
}

function shell(page) {
  return page.locator("[data-feedback-shell]");
}

async function openFrom(page, testId, kind) {
  const trigger = page.getByTestId(testId);
  await trigger.waitFor({ timeout: 15_000 });
  await trigger.click();
  await page.locator(`[data-feedback-shell="${kind}"]`).waitFor({ timeout: 8_000 });
}

async function waitSheetSettled(page) {
  await page.waitForFunction(() => {
    const shell = document.querySelector("[data-feedback-shell]");
    const title = shell?.querySelector("h2");
    const chip = shell?.querySelector(".feedback-types button");
    const send = shell?.querySelector(".feedback-send");
    if (!shell || !title || !chip || !send) return false;
    const tr = title.getBoundingClientRect();
    const cr = chip.getBoundingClientRect();
    const sr = send.getBoundingClientRect();
    return tr.top >= 0 && cr.top >= tr.bottom + 12 && sr.top >= 0 && sr.bottom <= window.innerHeight + 2;
  }, null, { timeout: 4_000 });
}

async function shortSheetFits(page) {
  return page.evaluate(() => {
    const shell = document.querySelector("[data-feedback-shell]");
    const title = shell?.querySelector("h2");
    const email = shell?.querySelector(".feedback-email");
    const send = shell?.querySelector(".feedback-send");
    const scroll = shell?.querySelector(".feedback-scroll");
    if (!shell || !title || !email || !send || !scroll) return { ok: false, reason: "missing" };
    const tr = title.getBoundingClientRect();
    const er = email.getBoundingClientRect();
    const sr = send.getBoundingClientRect();
    const cr = scroll.getBoundingClientRect();
    const vh = window.innerHeight;
    const titleVisible = tr.top >= -1 && tr.bottom <= vh + 1 && tr.height >= 16;
    const sendVisible = sr.top >= -1 && sr.bottom <= vh + 2;
    const visibleEmailBottom = Math.min(er.bottom, cr.bottom);
    const visibleEmailTop = Math.max(er.top, cr.top);
    const emailShows = visibleEmailBottom - visibleEmailTop > 8;
    const overlaps = emailShows && visibleEmailBottom > sr.top + 1 && visibleEmailTop < sr.bottom - 1;
    return {
      ok: titleVisible && sendVisible && !overlaps,
      titleTop: Math.round(tr.top),
      titleBottom: Math.round(tr.bottom),
      emailTop: Math.round(visibleEmailTop),
      emailBottom: Math.round(visibleEmailBottom),
      sendTop: Math.round(sr.top),
      vh,
    };
  });
}

async function waitOpened(page) {
  await page.waitForTimeout(3200);
}

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await prime(desktop);
  const page = await desktop.newPage();
  await gotoPath(page, "/");
  await clearOutbox(page);

  await page.getByTestId("footer-feedback").waitFor({ timeout: 15_000 });
  const footer = page.getByTestId("footer-feedback");
  await footer.focus();
  await footer.click();
  await page.locator('[data-feedback-shell="modal"]').waitFor({ timeout: 8_000 });
  await waitSheetSettled(page);
  const box = await page.locator('[data-feedback-shell="modal"]').boundingBox();
  record("desktop.modal-480", box !== null && Math.round(box.width) === 480, box ? `width ${Math.round(box.width)}` : "no box");
  const header = await page.evaluate(() => {
    const shell = document.querySelector('[data-feedback-shell="modal"]');
    const bar = shell?.querySelector(":scope > [data-vaul-handle] + div");
    const title = shell?.querySelector("h2");
    const chip = shell?.querySelector(".feedback-types button");
    const actions = shell?.querySelector(".feedback-actions");
    if (!bar || !title || !chip || !actions) return null;
    return {
      pad: getComputedStyle(bar).paddingTop,
      gap: Math.round(chip.getBoundingClientRect().top - title.getBoundingClientRect().bottom),
      bottom: getComputedStyle(actions).paddingBottom,
    };
  });
  record("desktop.header-pad-24", header?.pad === "24px", header ? header.pad : "missing");
  record("desktop.title-gap-16", header !== null && header.gap >= 16, header ? String(header.gap) : "missing");
  record("desktop.bottom-pad-24", header?.bottom === "24px", header ? header.bottom : "missing");
  await page.keyboard.press("Tab");
  const trapped = await page.evaluate(() => {
    const root = document.querySelector("[data-feedback-shell]");
    return Boolean(root && root.contains(document.activeElement));
  });
  record("desktop.focus-trapped", trapped);
  await page.keyboard.press("Escape");
  await page.locator("[data-feedback-shell]").waitFor({ state: "hidden", timeout: 8_000 }).catch(() => {});
  const returned = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "footer-feedback");
  record("desktop.esc-returns-focus", returned);

  await openFrom(page, "footer-feedback", "modal");
  await page.locator(".feedback-message").fill("too short");
  record("desktop.under-10-disabled", await page.locator(".feedback-send").isDisabled());
  await page.getByRole("button", { name: "Cancel" }).click();
  await shell(page).waitFor({ state: "hidden", timeout: 8_000 });
  await openFrom(page, "footer-feedback", "modal");
  const kept = await page.locator(".feedback-message").inputValue();
  record("desktop.cancel-keeps-draft", kept === "too short", kept);
  await page.locator(".feedback-message").fill("A calmer footer idea for the next release.");
  await page.getByLabel("Email (if you'd like a reply)").fill("guest@example.com");
  await waitOpened(page);
  await page.locator(".feedback-send").click();
  await page.getByText("Thanks, we read every message.").waitFor({ timeout: 15_000 });
  await shell(page).waitFor({ state: "hidden", timeout: 8_000 });
  const first = await outbox(page);
  const email = first.body.emails?.[0];
  record("desktop.guest-one-email", first.body.emails?.length === 1 && first.body.stored === 1, JSON.stringify({
    stored: first.body.stored,
    count: first.body.emails?.length,
  }));
  const text = email?.text || "";
  record(
    "desktop.guest-email-body",
    email?.to === "feedback@thelooktag.com" &&
      text.includes("From: guest") &&
      text.includes("Surface: desktop") &&
      text.includes(`Version: ${version}`) &&
      text.includes("Page: /") &&
      text.includes("Reply email: guest@example.com") &&
      email?.replyTo === "guest@example.com" &&
      !text.includes("<script>") &&
      !/\b\d{1,3}(\.\d{1,3}){3}\b/.test(text) &&
      !/cookie/i.test(text),
  );

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await prime(phone);
  const mobile = await phone.newPage();
  await gotoPath(mobile, "/login");
  await mobile.waitForFunction(() => document.documentElement.dataset.chrome === "phone", null, { timeout: 15_000 });
  record("phone.no-footer-feedback", (await mobile.getByTestId("footer-feedback").count()) === 0);
  await openFrom(mobile, "you-feedback", "sheet");
  const phonePad = await mobile.locator("[data-feedback-shell] > [data-vaul-handle] + div").evaluate((el) => getComputedStyle(el).paddingTop);
  record("phone.header-pad-12", phonePad === "12px", phonePad);
  await mobile.setViewportSize({ width: 390, height: 450 });
  await waitSheetSettled(mobile);
  await mobile.locator(".feedback-email").focus();
  const short = await shortSheetFits(mobile);
  record("phone.short-450", short.ok === true, JSON.stringify(short));
  await mobile.setViewportSize({ width: 390, height: 844 });
  const font = await mobile.locator(".feedback-message").evaluate((el) => getComputedStyle(el).fontSize);
  const scroll = await mobile.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  record("phone.no-zoom-font", font === "16px", font);
  record("phone.no-horizontal-scroll", scroll);
  await mobile.locator(".feedback-message").fill("A phone idea from the You tab.");
  await waitOpened(mobile);
  await mobile.locator(".feedback-send").click();
  await mobile.getByText("Thanks, we read every message.").waitFor({ timeout: 15_000 });
  await mobile.getByRole("button", { name: "Done" }).click();
  const second = await outbox(mobile);
  const phoneMail = second.body.emails?.[1];
  record(
    "phone.guest-email",
    second.body.emails?.length === 2 && (phoneMail?.text || "").includes("Surface: phone") && (phoneMail?.text || "").includes("Page: /login"),
    `count ${second.body.emails?.length}`,
  );

  await openFrom(mobile, "you-feedback", "sheet");
  const long = "x".repeat(2001);
  await mobile.locator(".feedback-message").fill(long);
  const capped = (await mobile.locator(".feedback-message").inputValue()).length;
  record("phone.over-2000-capped", capped === 2000, String(capped));
  await mobile.locator(".feedback-honey").fill("acme bots", { force: true });
  await mobile.locator(".feedback-message").fill("Honeypot should look like a normal idea.");
  await waitOpened(mobile);
  const beforeHoney = await outbox(mobile);
  await mobile.locator(".feedback-send").click();
  await mobile.getByText("Thanks, we read every message.").waitFor({ timeout: 15_000 });
  const afterHoney = await outbox(mobile);
  record(
    "phone.honeypot-fake-success",
    afterHoney.body.stored === beforeHoney.body.stored && afterHoney.body.emails?.length === beforeHoney.body.emails?.length,
  );
  await mobile.getByRole("button", { name: "Done" }).click();

  const rejected = await mobile.evaluate(async (openedAt) => {
    async function post(message) {
      const res = await fetch("/api/v1/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "idea",
          message,
          surface: "phone",
          openedAt,
          pageUrl: "/login",
          viewport: "390x844",
          locale: "en-GB",
        }),
      });
      return res.status;
    }
    const length = await post("y".repeat(2001));
    const urls = await post("see https://a.example https://b.example https://c.example www.d.example now");
    return { length, urls };
  }, Date.now() - 5000);
  record("api.over-2000-and-urls", rejected.length === 400 && rejected.urls === 400, JSON.stringify(rejected));

  const cross = await mobile.request.post(`${origin}/api/v1/feedback`, {
    headers: { "sec-fetch-site": "cross-site", "content-type": "application/json" },
    data: {
      type: "idea",
      message: "This cross site post must be refused.",
      surface: "phone",
      openedAt: Date.now() - 5000,
    },
  });
  record("api.cross-site-forbidden", cross.status() === 403, String(cross.status()));

  const tablet = await browser.newContext({ viewport: { width: 834, height: 1194 } });
  await prime(tablet);
  const pad = await tablet.newPage();
  await gotoPath(pad, "/login");
  await pad.waitForFunction(() => document.documentElement.dataset.chrome === "tablet", null, { timeout: 15_000 });
  await openFrom(pad, "you-feedback", "sheet");
  const tabletPad = await pad.locator("[data-feedback-shell] > [data-vaul-handle] + div").evaluate((el) => getComputedStyle(el).paddingTop);
  record("tablet.header-pad-12", tabletPad === "12px", tabletPad);
  record("tablet.sheet", (await pad.locator('[data-feedback-shell="sheet"]').count()) === 1);
  await pad.keyboard.press("Escape");

  await gotoPath(page, "/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Sign in to sync You" }).waitFor({ timeout: 8_000 });
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.waitForURL(/\/login\?/, { timeout: 15_000 });
  await page.locator("form[data-hydrated='true']").waitFor({ timeout: 15_000 });
  await signInAdmin(page);
  await page.waitForURL((url) => url.pathname === "/login" && !url.search, { timeout: 20_000 });
  await ready(page);
  await openFrom(page, "you-feedback", "modal");
  record("desktop.signed-in-hides-email", (await page.getByLabel("Email (if you'd like a reply)").count()) === 0);
  const htmlMessage = "Please <script>alert(1)</script> keep this idea for later.";
  await page.locator(".feedback-message").fill(htmlMessage);
  await waitOpened(page);
  await page.locator(".feedback-send").click();
  await page.getByText("Thanks, we read every message.").waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: "Done" }).click();
  const signed = await outbox(page);
  const signedMail = signed.body.emails?.at(-1);
  const signedText = signedMail?.text || "";
  const escapedScript = "&" + "lt;script" + "&" + "gt;";
  record(
    "desktop.signed-in-email",
    signedText.includes("From: @admin") &&
      signedText.includes("User id: admin") &&
      signedText.includes(escapedScript) &&
      !signedText.includes("<script>") &&
      signedMail?.replyTo === "admin@looktag.studio" &&
      signedMail?.html == null,
  );

  await page.route("**/api/v1/feedback", (route) => route.abort());
  await openFrom(page, "you-feedback", "modal");
  const networkText = "Keep this note when the network drops.";
  await page.locator(".feedback-message").fill(networkText);
  await waitOpened(page);
  await page.locator(".feedback-send").click();
  await page.getByText("Couldn't send. Try again.").waitFor({ timeout: 15_000 });
  record("desktop.network-keeps-text", (await page.locator(".feedback-message").inputValue()) === networkText);
  await page.unroute("**/api/v1/feedback");
  await page.getByRole("button", { name: "Cancel" }).click();

  const beforeFail = await outbox(page);
  await page.evaluate(async () => {
    await fetch("/api/v1/feedback/outbox", { method: "POST", credentials: "same-origin" });
  });
  await openFrom(page, "you-feedback", "modal");
  const failText = "Keep this note when email fails.";
  await page.locator(".feedback-message").fill(failText);
  await waitOpened(page);
  await page.locator(".feedback-send").click();
  await page.getByText("Couldn't send. Try again.").waitFor({ timeout: 15_000 });
  const afterFail = await outbox(page);
  record(
    "desktop.provider-fail-stores",
    (await page.locator(".feedback-message").inputValue()) === failText &&
      afterFail.body.stored === beforeFail.body.stored + 1 &&
      afterFail.body.emails.length === beforeFail.body.emails.length,
  );
  await page.getByRole("button", { name: "Cancel" }).click();

  await desktop.setOffline(true);
  await openFrom(page, "you-feedback", "modal");
  await page.locator(".feedback-message").fill("Offline note that must not send.");
  await page.getByText("You're offline").waitFor({ timeout: 8_000 });
  record("desktop.offline-disables-send", await page.locator(".feedback-send").isDisabled());
  await desktop.setOffline(false);
  await page.getByRole("button", { name: "Cancel" }).click();

  const filler = await page.evaluate(async (openedAt) => {
    const statuses = [];
    for (let n = 0; n < 3; n += 1) {
      const res = await fetch("/api/v1/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "other",
          message: `Extra signed in note ${n} for the hourly cap.`,
          surface: "desktop",
          openedAt,
          pageUrl: "/login",
          viewport: "1280x800",
          locale: "en-GB",
        }),
      });
      statuses.push(res.status);
    }
    return statuses;
  }, Date.now() - 5000);
  record("desktop.filler-ok", filler.every((status) => status === 200), JSON.stringify(filler));

  await openFrom(page, "you-feedback", "modal");
  const limitedText = "This sixth note should stay on screen.";
  await page.locator(".feedback-message").fill(limitedText);
  await waitOpened(page);
  await page.locator(".feedback-send").click();
  await page.getByText("You've sent a lot today. Try again later.").waitFor({ timeout: 15_000 });
  record("desktop.rate-limit-keeps-text", (await page.locator(".feedback-message").inputValue()) === limitedText);

  await phone.close();
  await tablet.close();
  await desktop.close();
} finally {
  await browser.close();
}

const wk = await webkit.launch();
try {
  const context = await wk.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("looktag-boot-v1", "done");
      localStorage.setItem("looktag-style-guide-v1", "done");
      localStorage.setItem("looktag-browse-coach-v1", "done");
    } catch {
      /* private mode */
    }
    const vv = Object.assign(new EventTarget(), {
      width: innerWidth,
      height: innerHeight,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
  });
  const page = await context.newPage();
  await gotoPath(page, "/login");
  await page.setViewportSize({ width: 390, height: 450 });
  await openFrom(page, "you-feedback", "sheet");
  await waitSheetSettled(page);
  await page.locator(".feedback-email").focus();
  const short = await shortSheetFits(page);
  record("iphone.short-450", short.ok === true, JSON.stringify(short));
  await page.setViewportSize({ width: 390, height: 844 });
  const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute("content");
  record("iphone.viewport-locks-scale", (viewportMeta || "").includes("maximum-scale=1"), viewportMeta || "");
  await page.locator(".feedback-message").focus();
  await page.evaluate(() => {
    window.visualViewport.height = 508;
    window.visualViewport.offsetTop = 0;
    window.visualViewport.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForFunction(() => {
    const send = document.querySelector(".feedback-send");
    const vv = window.visualViewport;
    if (!send || !vv) return false;
    const rect = send.getBoundingClientRect();
    const bottom = vv.offsetTop + vv.height;
    return rect.height >= 40 && rect.top >= vv.offsetTop - 1 && rect.bottom <= bottom + 2;
  }, null, { timeout: 8_000 });
  const metrics = await page.evaluate(() => {
    const field = document.querySelector(".feedback-message");
    const send = document.querySelector(".feedback-send");
    const vv = window.visualViewport;
    const rect = send.getBoundingClientRect();
    return {
      font: getComputedStyle(field).fontSize,
      scroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      sendBottom: rect.bottom,
      visibleBottom: vv.offsetTop + vv.height,
    };
  });
  record(
    "iphone.keyboard-send-visible",
    metrics.font === "16px" && metrics.scroll && metrics.sendBottom <= metrics.visibleBottom + 2,
    JSON.stringify(metrics),
  );
} finally {
  await wk.close();
}

if (failed) process.exit(1);
