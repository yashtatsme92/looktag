/**
 * Screenshot layer: toHaveScreenshot baselines per surface and viewport.
 *
 * Stability: reduced motion + animations disabled, fonts awaited, photos frozen
 * (hidden with CSS so the layout and the chrome over them stay visible),
 * analytics blocked, a fixed clock, and a small maxDiffPixelRatio. On the live
 * site (non-loopback BASE_URL) feed text that changes with new posts is masked.
 *
 * Update baselines: npm run test:visual:update (adds --update-snapshots).
 */
import { expect, test, type Page } from "@playwright/test";
import { SELECTORS, VIEWPORTS, VIEWPORT_KEYS } from "./design-rules.ts";
import { FIXED_NOW, SEL, openSurface, prepareContext, settleAnimations } from "./helpers.ts";
import { scrollToEnd } from "./measure.ts";
import { surfacesFor } from "./surfaces.ts";

test.describe.configure({ mode: "parallel" });

const FREEZE_CSS = [
  // Freeze photos: keep their boxes (layout is what we test), drop the pixels.
  "img, picture, video, canvas { visibility: hidden !important; }",
  "[style*=background-image] { background-image: none !important; }",
  "*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition: none !important; caret-color: transparent !important; }",
  "html, body, #native-main { scrollbar-width: none !important; }",
  "::-webkit-scrollbar { display: none !important; }",
].join("\n");

function isLive(baseURL: string | undefined): boolean {
  if (!baseURL) return false;
  return !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(baseURL);
}

async function waitForImages(page: Page): Promise<void> {
  await page
    .evaluate(async () => {
      const imgs = [...document.images].filter((i) => !i.complete);
      await Promise.race([
        Promise.all(
          imgs.map(
            (i) =>
              new Promise((r) => {
                i.addEventListener("load", r, { once: true });
                i.addEventListener("error", r, { once: true });
              }),
          ),
        ),
        new Promise((r) => setTimeout(r, 6000)),
      ]);
    })
    .catch(() => undefined);
}

for (const vpKey of VIEWPORT_KEYS) {
  const vp = VIEWPORTS[vpKey];
  test.describe("screens @ " + vpKey, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
      deviceScaleFactor: 1,
    });

    for (const surface of surfacesFor(process.env.BASE_URL)) {
      test(surface.key, async ({ page, context, baseURL }) => {
        await prepareContext(context);
        await page.clock.setFixedTime(FIXED_NOW);
        await openSurface(page, surface, vp);
        await page.addStyleTag({ content: FREEZE_CSS });
        await waitForImages(page);
        await settleAnimations(page);
        const mask = isLive(baseURL) ? [page.locator(SELECTORS.liveDynamicMask)] : [];
        const opts = {
          mask,
          maskColor: "#8a8a8a",
          animations: "disabled" as const,
          caret: "hide" as const,
          maxDiffPixelRatio: 0.01,
        };
        await expect(page).toHaveScreenshot(surface.key + "-" + vpKey + "-top.png", opts);
        if (surface.kind === "page") {
          await page.evaluate(scrollToEnd, { sel: SEL });
          await page.waitForTimeout(800);
          await settleAnimations(page);
          await expect(page).toHaveScreenshot(surface.key + "-" + vpKey + "-bottom.png", opts);
        }
      });
    }
  });
}
