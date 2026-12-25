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

    test("Share and Story card match Follow geometry", async ({ context, page }) => {
      await prepareContext(context);
      await openSurface(page, creator, viewport);
      const actions = page.locator(".creator-profile-actions");
      const follow = actions.locator(".follow-profile");
      const share = actions.getByRole("button", { name: "Share" });
      const story = actions.getByRole("button", { name: "Story card" });
      const phone = viewport.chrome === "phone";

      for (const button of [follow, share, story]) {
        await expect(button).toBeVisible();
        await expect(button).toHaveCSS("height", "44px");
        await expect(button).toHaveCSS("min-height", "44px");
        await expect(button).toHaveCSS("min-width", phone ? "0px" : "136px");
        await expect(button).toHaveCSS("padding", phone ? "0px 8px" : "0px 20px");
        await expect(button).toHaveCSS("border-radius", "12px");
        await expect(button).toHaveCSS("font-size", "14px");
        await expect(button).toHaveCSS("font-weight", "600");
        await expect(button).toHaveCSS("border-top-width", "1px");
      }

      const followBox = await follow.boundingBox();
      const shareBox = await share.boundingBox();
      const storyBox = await story.boundingBox();
      expect(followBox!.height).toBe(44);
      expect(shareBox!.height).toBe(44);
      expect(storyBox!.height).toBe(44);
      expect(shareBox!.y).toBe(followBox!.y);
      expect(storyBox!.y).toBe(followBox!.y);
      expect(shareBox!.y + shareBox!.height).toBe(followBox!.y + followBox!.height);
      expect(storyBox!.x + storyBox!.width).toBeLessThanOrEqual(viewport.width);
      if (phone) {
        expect(Math.abs(shareBox!.width - followBox!.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(storyBox!.width - followBox!.width)).toBeLessThanOrEqual(1);
      }
    });
  });
}
