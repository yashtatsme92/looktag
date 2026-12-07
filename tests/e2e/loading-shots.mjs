import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { BROWSE_COACH_KEY, BOOT_SKIP_KEY, STYLE_GUIDE_KEY, resolveOrigin } from "./helpers.mjs";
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
        if (viewport.width < 768) {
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
      } catch (error) {
        console.error("miss", tag, error instanceof Error ? error.message : error);
        await page.screenshot({ path: `${out}/miss-${tag}.png` }).catch(() => undefined);
      } finally {
        await session.context.close();
      }
    }
  }
} finally {
  await browser.close();
}
console.log("shots done", out);
