import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { BROWSE_COACH_KEY, BOOT_SKIP_KEY, STYLE_GUIDE_KEY, resolveAdminCredentials, resolveOrigin } from "./helpers.mjs";
import { delayServerFunctions } from "./loading-helpers.mjs";

const origin = resolveOrigin();
const out = "/tmp/looktag-loading/docs/loading-shots";
mkdirSync(out, { recursive: true });

const widths = [
  { name: "390", width: 390, height: 844 },
  { name: "834", width: 834, height: 1112 },
  { name: "1280", width: 1280, height: 800 },
];

async function shot(page, file) {
  await page.screenshot({ path: `${out}/${file}.png`, fullPage: false });
  console.log("shot", file);
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let bit = 0; bit < 8; bit += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const outBuf = Buffer.alloc(8 + body.length + 4);
  outBuf.writeUInt32BE(data.length, 0);
  body.copy(outBuf, 4);
  outBuf.writeUInt32BE(crc32(body), 8 + body.length);
  return outBuf;
}

function solidPng(width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) {
      const index = row + 1 + x * 3;
      raw[index] = 176;
      raw[index + 1] = 154;
      raw[index + 2] = 132;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const photo = "/tmp/looktag-loading-shot.png";
writeFileSync(photo, solidPng(900, 1200));

async function boot(browser, viewport, reduce) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: reduce ? "reduce" : "no-preference",
    locale: "en-GB",
  });
  await context.addInitScript(
    ({ guide, coach, boot }) => {
      localStorage.setItem(guide, "done");
      localStorage.setItem(coach, "done");
      sessionStorage.setItem(boot, "done");
      sessionStorage.setItem("looktag-load-delay", "4000");
    },
    { guide: STYLE_GUIDE_KEY, coach: BROWSE_COACH_KEY, boot: BOOT_SKIP_KEY },
  );
  const page = await context.newPage();
  await delayServerFunctions(page, ["/_serverFn/"], 2500);
  return { context, page };
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of widths) {
    for (const reduce of [false, true]) {
      const tag = `${viewport.name}${reduce ? "-reduce" : ""}`;
      const session = await boot(browser, viewport, reduce);
      const { page } = session;
      try {
        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        await page.locator("html.boot-react").waitFor({ timeout: 10_000 });
        await page.locator('a[href="/houses"]:visible').first().click();
        await page.locator(".skeleton-grid").first().waitFor({ timeout: 8_000 });
        await shot(page, `houses-${tag}`);

        await page.goto(`${origin}/looks/seed-sofia-sun-bleached-linen`, { waitUntil: "domcontentloaded" });
        await page.locator("html.boot-react").waitFor({ timeout: 10_000 });
        if (viewport.width < 1024) {
          await page.locator(".look-plate-shop").click();
          await page.locator(".look-sheet .skeleton-offer-row").first().waitFor({ timeout: 6_000 });
        } else {
          await page.locator(".wide-panel .skeleton-offer-row").first().waitFor({ timeout: 6_000 });
        }
        await shot(page, `shop-${tag}`);

        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        await page.locator("html.boot-react").waitFor({ timeout: 10_000 });
        await page.getByRole("button", { name: "Following" }).first().click();
        await page.locator(".skeleton-grid").first().waitFor({ timeout: 8_000 });
        await shot(page, `feed-${tag}`);

        await page.goto(`${origin}/create`, { waitUntil: "domcontentloaded" });
        await page.locator("html.boot-react").waitFor({ timeout: 10_000 });
        const client = await page.context().newCDPSession(page);
        await client.send("Emulation.setCPUThrottlingRate", { rate: 12 });
        await page.locator('input[type="file"]').first().setInputFiles(photo);
        await page.locator("[role=progressbar]").waitFor({ timeout: 4_000 });
        await shot(page, `create-${tag}`);
        await client.send("Emulation.setCPUThrottlingRate", { rate: 1 }).catch(() => undefined);
      } catch (error) {
        console.error("miss", tag, error instanceof Error ? error.message : error);
        await page.screenshot({ path: `${out}/miss-${tag}.png` }).catch(() => undefined);
      } finally {
        await session.context.close();
      }
    }
  }

  try {
    const { email, password } = resolveAdminCredentials();
    const adminViews = [
      ...widths.map((viewport) => ({ ...viewport, reduce: false })),
      { name: "390", width: 390, height: 844, reduce: true },
    ];
    for (const viewport of adminViews) {
      const tag = `${viewport.name}${viewport.reduce ? "-reduce" : ""}`;
      const context = await browser.newContext({
        viewport,
        reducedMotion: viewport.reduce ? "reduce" : "no-preference",
        locale: "en-GB",
      });
      await context.addInitScript(
        ({ guide, coach, bootKey }) => {
          localStorage.setItem(guide, "done");
          localStorage.setItem(coach, "done");
          sessionStorage.setItem(bootKey, "done");
        },
        { guide: STYLE_GUIDE_KEY, coach: BROWSE_COACH_KEY, bootKey: BOOT_SKIP_KEY },
      );
      const page = await context.newPage();
      try {
        await page.goto(`${origin}/login?next=${encodeURIComponent("/admin")}`, { waitUntil: "domcontentloaded" });
        await page.locator("form[data-hydrated='true']").waitFor({ timeout: 8_000 });
        await page.locator("#creator-email").fill(email.toLowerCase() === "hello@thelooktag.com" ? "admin" : email);
        await page.locator("#creator-password").fill(password);
        await page.locator("form").getByRole("button", { name: "Sign in with email" }).click();
        await page.waitForURL((url) => url.pathname.startsWith("/admin"), { timeout: 20_000 });
        await delayServerFunctions(page, ["/_serverFn/"], 2500);
        await page.goto(`${origin}/admin/houses`, { waitUntil: "domcontentloaded" });
        await page.locator(".skeleton-admin-row").first().waitFor({ timeout: 8_000 });
        await shot(page, `admin-${tag}`);
        if (viewport.name === "390") {
          await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded" });
          await page.locator(".you-home .skeleton-grid").first().waitFor({ timeout: 8_000 });
          await shot(page, `you-${tag}`);
        }
      } catch (error) {
        console.error("miss admin", tag, error instanceof Error ? error.message : error);
        await page.screenshot({ path: `${out}/miss-admin-${tag}.png` }).catch(() => undefined);
      } finally {
        await context.close();
      }
    }
  } catch (error) {
    console.error("admin shots skipped", error instanceof Error ? error.message : error);
  }
} finally {
  await browser.close();
}
console.log("shots done", out);
