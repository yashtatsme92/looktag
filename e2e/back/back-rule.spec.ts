import { expect, test, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "834", width: 834, height: 1194 },
  { name: "1194", width: 1194, height: 834 },
  { name: "1440", width: 1440, height: 900 },
] as const;

async function prime(page: Page) {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("looktag-boot-v1", "done");
      localStorage.setItem("looktag-style-guide-v1", "done");
      localStorage.setItem("looktag-browse-coach-v1", "done");
    } catch {
      /* private mode */
    }
  });
}

async function waitForApp(page: Page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button, a")].some((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactProps")),
      ),
    null,
    { timeout: 20_000 },
  );
}

async function surfaceScroll(page: Page) {
  return page.evaluate(() => {
    const feed = document.querySelector<HTMLElement>("[data-scroll-restoration-id='feed'], .echo-snap");
    const main = document.getElementById("native-main");
    return {
      href: location.pathname + location.search + location.hash,
      scrollY: window.scrollY,
      mainScroll: main?.scrollTop ?? 0,
      feedScroll: feed?.scrollTop ?? null,
      feedTab: document.querySelector(".echo-tabs [aria-current='page'], .wide-tabs [aria-current='page']")?.textContent?.trim() ?? "",
      youPane: document.querySelector(".you-switch-item[data-on='true']")?.textContent?.trim() ?? "",
      skeleton: Boolean(document.querySelector(".skeleton, .skeleton-grid, [data-skeleton]")),
      empty: /No looks yet|Look not found|Creator not found/.test(document.body.innerText),
    };
  });
}

async function scrollOrigin(page: Page, amount: number) {
  await page.evaluate((next) => {
    const feed = document.querySelector<HTMLElement>("[data-scroll-restoration-id='feed'], .echo-snap");
    if (feed && feed.scrollHeight > feed.clientHeight + 40) {
      feed.scrollTop = next;
      return;
    }
    const main = document.getElementById("native-main");
    if (main && getComputedStyle(main).overflowY === "auto") {
      main.scrollTop = next;
      return;
    }
    window.scrollTo(0, next);
  }, amount);
  await page.waitForTimeout(150);
}

function scrollDelta(before: Awaited<ReturnType<typeof surfaceScroll>>, after: Awaited<ReturnType<typeof surfaceScroll>>) {
  const beforeY = before.feedScroll && before.feedScroll > 1 ? before.feedScroll : Math.max(before.scrollY, before.mainScroll);
  const afterY = after.feedScroll && after.feedScroll > 1 ? after.feedScroll : Math.max(after.scrollY, after.mainScroll);
  return Math.abs(afterY - beforeY);
}

async function openLookFrom(page: Page, selector = "a[href*='/looks/']") {
  const links = page.locator(selector);
  await expect(links.first()).toBeAttached({ timeout: 15_000 });
  const count = await links.count();
  let clicked = false;
  for (let i = 0; i < count; i += 1) {
    const link = links.nth(i);
    const box = await link.boundingBox();
    if (box && box.width > 8 && box.height > 8) {
      await link.click();
      clicked = true;
      break;
    }
  }
  if (!clicked) {
    await links.first().evaluate((node) => (node as HTMLAnchorElement).click());
  }
  await page.locator(".look-plate, .wide-look").first().waitFor({ timeout: 15_000 });
}

async function clickBack(page: Page) {
  const back = page.getByRole("button", { name: "Back", exact: true });
  await expect(back).toBeVisible();
  await back.focus();
  await expect(back).toBeFocused();
  await back.click();
}

test.describe("stay-on-look Back rule", () => {
  test.beforeEach(async ({ page }) => {
    await prime(page);
  });

  for (const viewport of VIEWPORTS) {
    test(`deep link Back goes Home For you at the top (${viewport.name})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/looks/seed-sunday-coat");
      await waitForApp(page);
      await page.locator(".look-plate, .wide-look").first().waitFor({ timeout: 15_000 });
      await clickBack(page);
      await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });
      const after = await surfaceScroll(page);
      expect(after.href === "/" || after.href.startsWith("/?")).toBeTruthy();
      expect(after.feedTab === "" || /For you/i.test(after.feedTab)).toBeTruthy();
      expect(after.scrollY).toBe(0);
      expect(after.empty).toBeFalsy();
      expect(after.skeleton).toBeFalsy();
    });

    test(`For you scroll restores within one tile (${viewport.name})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/");
      await waitForApp(page);
      await page.locator("a[href*='/looks/']").first().waitFor({ state: "attached", timeout: 15_000 });
      await scrollOrigin(page, viewport.width < 768 ? 1660 : 900);
      const before = await surfaceScroll(page);
      await openLookFrom(page);
      await clickBack(page);
      await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });
      await page.waitForTimeout(400);
      const after = await surfaceScroll(page);
      expect(after.skeleton).toBeFalsy();
      expect(scrollDelta(before, after)).toBeLessThan(viewport.width < 768 ? 560 : 420);
    });
  }

  test("Following, creator, Houses, You Saved, and Echo origins restore", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.addInitScript(() => {
      localStorage.setItem("looktag-followed-creators-v1", JSON.stringify(["seed-maya-chen"]));
      localStorage.setItem("looktag-saved-v1", JSON.stringify(["seed-sunday-coat", "seed-gallery-hour"]));
    });

    await page.goto("/");
    await waitForApp(page);
    await page.getByRole("button", { name: "Following" }).click();
    await page.waitForTimeout(400);
    await scrollOrigin(page, 240);
    const followingBefore = await surfaceScroll(page);
    const followingLook = page.locator("a[href*='/looks/']").first();
    if (await followingLook.count()) {
      await openLookFrom(page);
      await clickBack(page);
      await page.waitForTimeout(500);
      const followingAfter = await surfaceScroll(page);
      expect(followingAfter.href).toContain("tab=following");
      expect(scrollDelta(followingBefore, followingAfter)).toBeLessThan(420);
    }

    await page.goto("/maya-chen");
    await waitForApp(page);
    await page.locator("a[href*='/looks/']").first().waitFor({ state: "attached", timeout: 15_000 });
    await scrollOrigin(page, 280);
    const creatorBefore = await surfaceScroll(page);
    await openLookFrom(page);
    await clickBack(page);
    await page.waitForURL(/\/maya-chen/, { timeout: 10_000 });
    const creatorAfter = await surfaceScroll(page);
    expect(scrollDelta(creatorBefore, creatorAfter)).toBeLessThan(420);

    await page.goto("/creators/seed-maya-chen");
    await waitForApp(page);
    await page.waitForURL(/\/maya-chen/, { timeout: 10_000 });
    await openLookFrom(page);
    await clickBack(page);
    await page.waitForURL(/\/maya-chen/, { timeout: 10_000 });

    await page.goto("/houses/label-atelier-noir/kinkistyles");
    await waitForApp(page);
    await page.locator("a[href*='/looks/']").first().waitFor({ state: "attached", timeout: 15_000 });
    await scrollOrigin(page, 220);
    const houseBefore = await surfaceScroll(page);
    await openLookFrom(page);
    await clickBack(page);
    await page.waitForURL(/kinkistyles/, { timeout: 10_000 });
    const houseAfter = await surfaceScroll(page);
    expect(scrollDelta(houseBefore, houseAfter)).toBeLessThan(420);

    await page.goto("/login");
    await waitForApp(page);
    await page.locator("a.you-card, a[href*='/looks/']").first().waitFor({ state: "attached", timeout: 15_000 });
    await scrollOrigin(page, 180);
    const savedBefore = await surfaceScroll(page);
    await openLookFrom(page, "a.you-card, a[href*='/looks/']");
    await clickBack(page);
    await page.waitForURL(/\/login/, { timeout: 10_000 });
    const savedAfter = await surfaceScroll(page);
    expect(savedAfter.youPane === "" || /Saved/i.test(savedAfter.youPane)).toBeTruthy();
    expect(scrollDelta(savedBefore, savedAfter)).toBeLessThan(420);

    await page.goto("/login?pane=drafts");
    await waitForApp(page);
    await page.getByRole("tab", { name: "Drafts" }).click();
    const published = page.locator("[data-look-state='published'] a[href*='/looks/']").first();
    if (await published.count()) {
      await published.click();
      await page.locator(".look-plate, .wide-look").first().waitFor({ timeout: 15_000 });
      await clickBack(page);
      await page.waitForURL(/pane=drafts/, { timeout: 10_000 });
    }

    await page.goto("/echo/seed-sunday-coat");
    await waitForApp(page);
    await page.locator("[data-echo-page]").waitFor({ timeout: 15_000 });
    await scrollOrigin(page, 360);
    const echoBefore = await surfaceScroll(page);
    await openLookFrom(page, "[data-echo-page] a.echo-page-tile-hit, [data-echo-page] a[href*='/looks/']");
    await clickBack(page);
    await page.waitForURL(/\/echo\/seed-sunday-coat/, { timeout: 10_000 });
    await expect(page.locator("[data-echo-page]")).toBeVisible();
    const echoAfter = await surfaceScroll(page);
    expect(scrollDelta(echoBefore, echoAfter)).toBeLessThan(420);
  });

  test("browser Back restores For you and a deep-link visit can leave the site", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await waitForApp(page);
    await scrollOrigin(page, 700);
    const before = await surfaceScroll(page);
    await openLookFrom(page);
    await page.goBack();
    await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });
    await page.waitForTimeout(400);
    const after = await surfaceScroll(page);
    expect(scrollDelta(before, after)).toBeLessThan(420);

    await page.goto("/looks/seed-sunday-coat");
    await waitForApp(page);
    await clickBack(page);
    await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });
    await page.goBack();
    await page.waitForTimeout(400);
    expect(page.url()).not.toContain("/looks/seed-sunday-coat");
  });
});
