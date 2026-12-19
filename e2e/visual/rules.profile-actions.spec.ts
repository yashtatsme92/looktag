import { expect, test } from "@playwright/test";
import { VIEWPORTS, VIEWPORT_KEYS } from "./design-rules.ts";
import { openSurface, prepareContext } from "./helpers.ts";
import { SURFACES } from "./surfaces.ts";

const creator = SURFACES.find((surface) => surface.key === "creator")!;

for (const key of VIEWPORT_KEYS) {
  const viewport = VIEWPORTS[key];
  test.describe(`creator actions @ ${key}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch,
    });

    test("Share matches Follow geometry", async ({ context, page }) => {
      await prepareContext(context);
      await openSurface(page, creator, viewport);
      const follow = page.locator(".creator-profile-actions .follow-profile");
      const share = page.locator(".creator-profile-actions .house-ghost");
      await expect(follow).toBeVisible();
      await expect(share).toBeVisible();

      for (const button of [follow, share]) {
        await expect(button).toHaveCSS("height", "44px");
        await expect(button).toHaveCSS("min-height", "44px");
        await expect(button).toHaveCSS("min-width", "136px");
        await expect(button).toHaveCSS("padding", "0px 20px");
        await expect(button).toHaveCSS("border-radius", "12px");
        await expect(button).toHaveCSS("font-size", "14px");
        await expect(button).toHaveCSS("font-weight", "600");
        await expect(button).toHaveCSS("border-top-width", "1px");
      }

      const followBox = await follow.boundingBox();
      const shareBox = await share.boundingBox();
      expect(followBox!.height).toBe(44);
      expect(shareBox!.height).toBe(44);
      expect(shareBox!.y).toBe(followBox!.y);
      expect(shareBox!.y + shareBox!.height).toBe(followBox!.y + followBox!.height);
      expect(shareBox!.x + shareBox!.width).toBeLessThanOrEqual(viewport.width);
    });
  });
}
