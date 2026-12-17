/**
 * Shared helpers for the visual suite: open a surface the same way every time,
 * collect measurements, and turn them into plain-word violations.
 */
import { readFileSync } from "node:fs";
import type { BrowserContext, Page } from "@playwright/test";
import {
  CIRCLE_ALLOWED_SELECTORS,
  COLOUR_POLICY,
  COLOUR_TOKENS,
  CONTROL_MIN_HEIGHT,
  CONTROL_RADIUS,
  CONTROL_SELECTOR,
  FOOTER_GAP,
  FOOTER_TOLERANCE_PX,
  GRID_GAP,
  NEAR_GUTTER_WINDOW_PX,
  OVERLAY_RADIUS,
  PAGE_TOP,
  SELECTORS,
  SHEET_PADDING,
  SPACING_ALLOWLIST,
  SPACING_PROPS,
  SPACING_SCALE,
  TITLE_SELECTOR,
  TITLE_TO_CONTENT,
  TOLERANCE_PX,
  BELOW_FOOTER,
  expectedContentEdge,
  expectedFormEdge,
  expectedReadingEdge,
  type RuleId,
  type ViewportSpec,
} from "./design-rules.ts";
import type { Surface } from "./surfaces.ts";
import {
  collectBottom,
  collectOverlay,
  collectPage,
  collectStyle,
  scrollToEnd,
  scrollToStart,
  type BottomFacts,
  type OverlayFacts,
  type PageFacts,
  type Selectors,
  type StyleFacts,
} from "./measure.ts";

export const SEL: Selectors = {
  appBar: SELECTORS.appBar,
  wordmark: SELECTORS.wordmark,
  tabBar: SELECTORS.tabBar,
  main: SELECTORS.main,
  footer: SELECTORS.footer,
  overlayCandidates: SELECTORS.overlayCandidates,
  pin: SELECTORS.pin,
};

/** Fixed clock for screenshots: relative dates ("2 days ago") stay put. */
export const FIXED_NOW = new Date("2026-12-01T10:00:00Z");

const BLOCKED_HOSTS =
  /(posthog\.com|posthog-|google-analytics\.com|googletagmanager\.com|sentry\.io|doubleclick\.net)/;

/** Skip the boot splash and first-run coach marks; block analytics. Same keys as tests/e2e/helpers.mjs. */
export async function prepareContext(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("looktag-boot-v1", "done");
      localStorage.setItem("looktag-style-guide-v1", "done");
      localStorage.setItem("looktag-browse-coach-v1", "done");
    } catch {
      /* storage blocked */
    }
  });
  await context.route(BLOCKED_HOSTS, (route) => route.abort());
}

export async function settle(page: Page, extraMs = 600): Promise<void> {
  await page
    .waitForFunction(() => document.documentElement.dataset.routeReady === "true", null, {
      timeout: 20_000,
    })
    .catch(() => undefined);
  await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => undefined);
  await page.waitForTimeout(extraMs);
}

/** Wait until running CSS and Web Animations finish (sheets sliding in). */
export async function settleAnimations(page: Page): Promise<void> {
  await page
    .evaluate(async () => {
      const running = document
        .getAnimations()
        .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity);
      await Promise.race([
        Promise.all(running.map((a) => a.finished.catch(() => undefined))),
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    })
    .catch(() => undefined);
  await page.waitForTimeout(300);
}

export async function declineConsent(page: Page): Promise<void> {
  const b = page.getByRole("button", { name: /^decline$/i }).first();
  if (await b.isVisible().catch(() => false)) {
    await b.click({ timeout: 3_000 }).catch(() => undefined);
    await page.waitForTimeout(600);
  }
}

async function clickVisible(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  what: string,
): Promise<void> {
  const target = locator.filter({ visible: true }).first();
  await target.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {
    throw new Error("Could not find " + what + " to open the surface");
  });
  await target.click({ timeout: 6_000 });
}

export async function openSurface(page: Page, surface: Surface, vp: ViewportSpec): Promise<void> {
  await page.goto(surface.path, { waitUntil: "domcontentloaded" });
  await settle(page);
  await declineConsent(page);
  // Preview a fix without a deploy: VISUAL_INJECT_CSS=path/to/fix.css injects a stylesheet on every surface.
  if (process.env.VISUAL_INJECT_CSS) {
    await page.addStyleTag({ content: readFileSync(process.env.VISUAL_INJECT_CSS, "utf8") });
    await page.waitForTimeout(300);
  }
  switch (surface.open) {
    case "echo":
      await clickVisible(page, page.locator('button[aria-label="Echo"]'), "the Echo button");
      await page.waitForTimeout(1500);
      break;
    case "signin":
      await clickVisible(
        page,
        page.getByRole("button", { name: /^sign in$/i }),
        "the Sign in button",
      );
      break;
    case "feedback":
      await clickVisible(
        page,
        page.getByRole("button", { name: /send feedback/i }),
        "the Send feedback button",
      );
      break;
    case "privacy-choices":
      await clickVisible(
        page,
        page.getByRole("button", { name: /^privacy choices$/i }),
        "the Privacy choices button",
      );
      break;
    case "shop":
      if (vp.chrome === "phone")
        await clickVisible(page, page.getByRole("button", { name: /^shop$/i }), "the Shop button");
      else await clickVisible(page, page.locator(SELECTORS.pin), "a pin");
      break;
    default:
      break;
  }
  if (surface.open) await page.waitForTimeout(800);
  await settleAnimations(page);
}

export interface SurfaceFacts {
  page?: PageFacts;
  bottom?: BottomFacts;
  overlay?: OverlayFacts;
  style: StyleFacts;
}

export async function measureSurface(page: Page, surface: Surface): Promise<SurfaceFacts> {
  const styleCfg = (roots: string) => ({
    roots,
    controlSelector: CONTROL_SELECTOR,
    titleSelector: TITLE_SELECTOR,
    circleAllowed: CIRCLE_ALLOWED_SELECTORS,
    spacingProps: SPACING_PROPS,
  });
  if (surface.kind === "overlay") {
    const overlay = await page.evaluate(collectOverlay, { sel: SEL });
    const style = await page.evaluate(collectStyle, styleCfg("[data-vt-scope]"));
    return { overlay, style };
  }
  await page.evaluate(scrollToStart, { sel: SEL });
  await page.waitForTimeout(300);
  const pageFacts = await page.evaluate(collectPage, { sel: SEL });
  const style = await page.evaluate(
    collectStyle,
    styleCfg([SEL.appBar, SEL.main, SEL.tabBar].join(",")),
  );
  await page.evaluate(scrollToEnd, { sel: SEL });
  await page.waitForTimeout(900);
  const bottom = await page.evaluate(collectBottom, { sel: SEL });
  await page.evaluate(scrollToStart, { sel: SEL });
  return { page: pageFacts, bottom, style };
}

// ---------------------------------------------------------------- rule evaluation

export interface Violation {
  rule: RuleId;
  surface: string;
  viewport: string;
  /** What is wrong, in plain words. */
  message: string;
  /** The measured value used for known-issue matching (px number, or a colour like "#6b6b6b"). */
  value: number | string;
  expected: number | string;
  /** Element description (tag.classes "label"). */
  target: string;
}

const off = (a: number, b: number, tol = TOLERANCE_PX) => Math.abs(a - b) > tol;
const hex = (v: readonly number[]) =>
  "#" +
  v
    .slice(0, 3)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");

export function evaluateRule(
  rule: RuleId,
  surface: Surface,
  vp: ViewportSpec,
  f: SurfaceFacts,
): Violation[] {
  const out: Violation[] = [];
  const at = surface.label + " @ " + vp.key;
  const v = (message: string, value: number | string, expected: number | string, target: string) =>
    out.push({
      rule,
      surface: surface.key,
      viewport: vp.key,
      message: at + ": " + message,
      value,
      expected,
      target,
    });
  const p = f.page;
  const b = f.bottom;
  const o = f.overlay;
  const chrome = vp.chrome;
  const expEdge =
    surface.layout === "reading"
      ? expectedReadingEdge(vp.width, chrome)
      : surface.layout === "form"
        ? expectedFormEdge(vp.width, chrome)
        : expectedContentEdge(vp.width, chrome);

  switch (rule) {
    case "gutter": {
      if (!p) break;
      const flow = p.items.filter((i) => !i.bleed && i.l >= 0 && i.r <= p.vw + 0.5);
      if (!flow.length) break;
      const minL = Math.min(...flow.map((i) => i.l));
      const first = flow.find((i) => i.l === minL);
      if (off(minL, expEdge))
        v(
          "content starts " + minL + "px from the left edge, expected " + expEdge,
          minL,
          expEdge,
          first ? first.desc : "",
        );
      const blocks = flow.filter((i) => i.k !== "text");
      if (blocks.length) {
        const maxR = Math.max(...blocks.map((i) => i.r));
        const right = Math.round((p.vw - maxR) * 10) / 10;
        const colW = p.vw - 2 * expEdge;
        const widest = Math.max(...blocks.map((i) => i.r - i.l));
        if (widest > colW * 0.6 && off(right, expEdge)) {
          const blk = blocks.find((i) => i.r === maxR);
          v(
            "content ends " + right + "px from the right edge, expected " + expEdge,
            right,
            expEdge,
            blk ? blk.desc : "",
          );
        }
      }
      // Near-misses: unboxed content a few px inside the gutter line (V05, V06).
      const near = flow.filter(
        (i) =>
          !i.boxed &&
          i.l > minL + TOLERANCE_PX &&
          i.l <= minL + NEAR_GUTTER_WINDOW_PX &&
          i.k !== "media",
      );
      const seen = new Set<number>();
      for (const i of near) {
        const x = Math.round(i.l);
        if (seen.has(x)) continue;
        seen.add(x);
        v(
          "an element sits " +
            i.l +
            "px from the left, " +
            Math.round((i.l - minL) * 10) / 10 +
            "px off the gutter line at " +
            minL,
          i.l,
          minL,
          i.desc,
        );
      }
      break;
    }
    case "logo-edge": {
      // Tablet and desktop header only: the phone bars put a back button before the wordmark.
      if (!p || p.wordmarkLeft === null || surface.layout !== "container" || chrome === "phone")
        break;
      const flow = p.items.filter((i) => !i.bleed && i.l >= 0 && i.r <= p.vw + 0.5);
      if (!flow.length) break;
      const minL = Math.min(...flow.map((i) => i.l));
      if (off(minL, p.wordmarkLeft))
        v(
          "content starts at " + minL + "px but the header logo starts at " + p.wordmarkLeft + "px",
          minL,
          p.wordmarkLeft,
          "header logo",
        );
      break;
    }
    case "page-top": {
      if (!p || !p.firstLine) break;
      const exp = PAGE_TOP[chrome];
      if (off(p.firstLine.top, exp))
        v(
          "first line sits " + p.firstLine.top + "px below the app bar, expected " + exp,
          p.firstLine.top,
          exp,
          p.firstLine.desc,
        );
      break;
    }
    case "title-gap": {
      if (!p || !p.titleNext) break;
      if (off(p.titleNext.gap, TITLE_TO_CONTENT))
        v(
          "the title is followed by content " +
            p.titleNext.gap +
            "px below it, expected " +
            TITLE_TO_CONTENT,
          p.titleNext.gap,
          TITLE_TO_CONTENT,
          p.titleNext.desc,
        );
      break;
    }
    case "footer-gap": {
      if (!b || !b.hasFooter || b.footerLinkTop === null || b.lastContentBottom === null) break;
      const gap = Math.round((b.footerLinkTop - b.lastContentBottom) * 10) / 10;
      const exp = FOOTER_GAP[chrome];
      if (off(gap, exp, FOOTER_TOLERANCE_PX))
        v(
          "the footer links start " +
            gap +
            "px below the last content (" +
            b.lastDesc +
            "), expected " +
            exp,
          gap,
          exp,
          b.lastDesc || "",
        );
      break;
    }
    case "below-footer": {
      if (!b || !b.hasFooter) break;
      if (off(b.below, BELOW_FOOTER, FOOTER_TOLERANCE_PX))
        v(
          b.below +
            "px of space sits below the footer (" +
            b.belowParts.join("; ") +
            "), expected none",
          b.below,
          BELOW_FOOTER,
          b.belowParts[0] || "",
        );
      break;
    }
    case "tabbar-clearance": {
      if (!b || chrome !== "phone") break;
      for (const h of b.hiddenUnderTab)
        v(
          h.desc +
            " ends at " +
            h.bottom +
            "px, under the tab bar that starts at " +
            b.tabTop +
            "px",
          h.bottom,
          b.tabTop ?? 0,
          h.desc,
        );
      break;
    }
    case "grid-gap": {
      if (!p) break;
      const exp = GRID_GAP[chrome];
      for (const g of p.grids) {
        if (g.colGap !== null && off(g.colGap, exp))
          v(
            "look grid " + g.desc + " has a " + g.colGap + "px column gap, expected " + exp,
            g.colGap,
            exp,
            g.desc,
          );
        if (g.rowGap !== null && off(g.rowGap, exp) && g.rowGap < 200)
          v(
            "look grid " + g.desc + " has a " + g.rowGap + "px row gap, expected " + exp,
            g.rowGap,
            exp,
            g.desc,
          );
      }
      break;
    }
    case "sheet-padding": {
      if (!o) break;
      if (!o.found) {
        v(
          "the sheet or modal did not open, so its padding could not be checked",
          "missing",
          "open",
          surface.open || "",
        );
        break;
      }
      const exp = SHEET_PADDING[chrome];
      if (o.inkLeft !== null && off(o.inkLeft, exp))
        v(
          "content is inset " +
            o.inkLeft +
            "px from the left edge of " +
            o.desc +
            ", expected " +
            exp,
          o.inkLeft,
          exp,
          o.desc,
        );
      if (o.inkRight !== null && off(o.inkRight, exp))
        v(
          "controls are inset " +
            o.inkRight +
            "px from the right edge of " +
            o.desc +
            ", expected " +
            exp,
          o.inkRight,
          exp,
          o.desc,
        );
      break;
    }
    case "overlay-radius": {
      if (!o || !o.found) break;
      const [tl, tr, br, bl] = o.radii;
      const corners = o.docked === "bottom" ? [tl, tr] : [tl, tr, br, bl];
      const bad = corners.filter((c) => off(c, OVERLAY_RADIUS));
      if (bad.length)
        v(
          o.desc +
            " has corner radius " +
            o.radii.join("/") +
            ", expected " +
            OVERLAY_RADIUS +
            (o.docked === "bottom" ? " on the top corners" : ""),
          bad[0],
          OVERLAY_RADIUS,
          o.desc,
        );
      break;
    }
    case "control-size": {
      for (const c of f.style.controls) {
        if (c.h < CONTROL_MIN_HEIGHT - TOLERANCE_PX)
          v(
            c.desc +
              " is " +
              c.h +
              "px tall, expected at least " +
              CONTROL_MIN_HEIGHT +
              (c.n > 1 ? " (" + c.n + " like it)" : ""),
            c.h,
            CONTROL_MIN_HEIGHT,
            c.fp,
          );
      }
      break;
    }
    case "control-radius": {
      for (const c of f.style.controls) {
        if (!c.boxed) continue;
        if (c.circle && !c.allowedCircle)
          v(
            c.desc + " is a circle or pill (radius " + c.radius + "); circles are only for pins",
            "circle",
            CONTROL_RADIUS,
            c.fp,
          );
        else if (!c.circle && off(c.radius, CONTROL_RADIUS))
          v(
            c.desc + " has radius " + c.radius + ", expected " + CONTROL_RADIUS,
            c.radius,
            CONTROL_RADIUS,
            c.fp,
          );
      }
      break;
    }
    case "title-ellipsis": {
      for (const e of f.style.ellipsis)
        v(e.desc + " is cut off with " + e.how + "; titles must wrap", e.how, "wrap", e.fp);
      break;
    }
    case "colour": {
      const tokens = Object.values(COLOUR_TOKENS) as readonly (readonly number[])[];
      const same = (a: readonly number[], t: readonly number[]) =>
        Math.abs(a[0] - t[0]) <= 2 && Math.abs(a[1] - t[1]) <= 2 && Math.abs(a[2] - t[2]) <= 2;
      const byHex = new Map<string, { props: Set<string>; examples: string[]; n: number }>();
      for (const c of f.style.colours) {
        const rgb = c.rgba;
        const isToken = tokens.some((t) => same(rgb, t));
        if (isToken && (rgb[3] === 1 || COLOUR_POLICY.alphaOfTokens)) continue;
        if (COLOUR_POLICY.allowlist.some((a) => same(rgb, a.rgb) && (!a.alphaOnly || rgb[3] < 1)))
          continue;
        const key = hex(rgb) + (rgb[3] < 1 ? "@" + rgb[3] : "");
        const e = byHex.get(key) || { props: new Set<string>(), examples: [], n: 0 };
        e.props.add(c.prop);
        if (e.examples.length < 3) e.examples.push(c.desc);
        e.n += c.n;
        byHex.set(key, e);
      }
      for (const [key, e] of byHex)
        v(
          "off-palette colour " +
            key +
            " used as " +
            [...e.props].join("/") +
            " on " +
            e.n +
            " element(s), e.g. " +
            e.examples.join(", "),
          key.split("@")[0],
          "#111 / #f4f4f4 / #fff",
          e.examples[0],
        );
      break;
    }
    case "spacing-scale": {
      const allowed = [...SPACING_SCALE, ...SPACING_ALLOWLIST.map((a) => a.value)];
      const byVal = new Map<number, { props: Set<string>; examples: string[]; n: number }>();
      for (const s of f.style.spacing) {
        if (allowed.some((a) => !off(s.value, a))) continue;
        const e = byVal.get(s.value) || { props: new Set<string>(), examples: [], n: 0 };
        e.props.add(s.prop);
        if (e.examples.length < 3 && !e.examples.includes(s.fp)) e.examples.push(s.fp);
        e.n += s.n;
        byVal.set(s.value, e);
      }
      for (const [val, e] of [...byVal].sort((a, z) => a[0] - z[0]))
        v(
          "off-scale spacing " +
            val +
            "px (" +
            [...e.props].join(", ") +
            ") on " +
            e.n +
            " element(s), e.g. " +
            e.examples.join(", "),
          val,
          SPACING_SCALE.join("/"),
          e.examples[0],
        );
      break;
    }
  }
  return out;
}
