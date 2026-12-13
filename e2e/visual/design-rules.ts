/**
 * Looktag design rules: the single source of truth for the visual suite.
 *
 * Every number the rule layer asserts comes from this file. The values are the
 * locked design system plus the spacing rule from the 13 Dec 2026 spacing audit
 * (proposed-rule.md). Change a rule here and every spec picks it up.
 */

export type ViewportKey = "phone-390" | "tablet-834" | "desktop-1194" | "desktop-1440";
export type Chrome = "phone" | "tablet" | "desktop";

export interface ViewportSpec {
  key: ViewportKey;
  width: number;
  height: number;
  /** Which chrome the app renders at this width (phone below 768, tablet 768-1023, desktop 1024+). */
  chrome: Chrome;
  isMobile: boolean;
  hasTouch: boolean;
}

export const VIEWPORTS: Record<ViewportKey, ViewportSpec> = {
  "phone-390": {
    key: "phone-390",
    width: 390,
    height: 844,
    chrome: "phone",
    isMobile: true,
    hasTouch: true,
  },
  "tablet-834": {
    key: "tablet-834",
    width: 834,
    height: 1194,
    chrome: "tablet",
    isMobile: false,
    hasTouch: true,
  },
  "desktop-1194": {
    key: "desktop-1194",
    width: 1194,
    height: 834,
    chrome: "desktop",
    isMobile: false,
    hasTouch: true,
  },
  "desktop-1440": {
    key: "desktop-1440",
    width: 1440,
    height: 900,
    chrome: "desktop",
    isMobile: false,
    hasTouch: false,
  },
};

export const VIEWPORT_KEYS = Object.keys(VIEWPORTS) as ViewportKey[];

/** Every px comparison allows this much drift (sub-pixel rounding). */
export const TOLERANCE_PX = 1;

// ---------------------------------------------------------------- layout

/** Page gutter: content edge to viewport (or to the container edge). */
export const GUTTER: Record<Chrome, number> = { phone: 16, tablet: 24, desktop: 32 };

/** Max width of the page container incl. its gutter (84rem). At 1440 the content edge is 80, same as the header wordmark. */
export const CONTAINER_MAX = 1344;

/** Expected left content edge for container pages. */
export function expectedContentEdge(vw: number, chrome: Chrome): number {
  const g = GUTTER[chrome];
  if (chrome === "phone") return g;
  return Math.max(g, (vw - CONTAINER_MAX) / 2 + g);
}

/** Reading column for Privacy, Terms, About and Impressum: 680px, centred, no inner padding. */
export const READING_COLUMN = 680;

export function expectedReadingEdge(vw: number, chrome: Chrome): number {
  if (chrome === "phone") return GUTTER.phone;
  return Math.max(GUTTER[chrome], (vw - READING_COLUMN) / 2);
}

/** Form column for /house apply and the admin gate: 560px, centred. */
export const FORM_COLUMN = 560;

export function expectedFormEdge(vw: number, chrome: Chrome): number {
  if (chrome === "phone") return GUTTER.phone;
  return Math.max(GUTTER[chrome], (vw - FORM_COLUMN) / 2);
}

/** App bar bottom to the first line of the page (kicker or title). */
export const PAGE_TOP: Record<Chrome, number> = { phone: 12, tablet: 32, desktop: 32 };

/** Title bottom to the first piece of content under it. */
export const TITLE_TO_CONTENT = 16;

/** Last content to the first footer link (footer top padding included). */
export const FOOTER_GAP: Record<Chrome, number> = { phone: 24, tablet: 48, desktop: 48 };

/** Space below the footer (container padding, margins, trailing siblings). The footer owns its own bottom padding. */
export const BELOW_FOOTER = 0;

/** Look grids (Home, Echo, creator, House looks). */
export const GRID_GAP: Record<Chrome, number> = { phone: 16, tablet: 16, desktop: 24 };

/** Sheets and modals: content inset from the panel edge. */
export const SHEET_PADDING: Record<Chrome, number> = { phone: 16, tablet: 24, desktop: 24 };

/** Footer-gap and below-footer use a slightly looser tolerance, as in the audit (4px). */
export const FOOTER_TOLERANCE_PX = 4;

/** Off-gutter edges: content that sits this close to the gutter but not on it is drift (V05, V06). */
export const NEAR_GUTTER_WINDOW_PX = 12;

// ---------------------------------------------------------------- controls

export const CONTROL_MIN_HEIGHT = 44;
export const CONTROL_RADIUS = 12;
/** Circles (radius >= half the height) are allowed only on these selectors. */
export const CIRCLE_ALLOWED_SELECTORS = [".tag-pin"];
/** What counts as a control. Text links in running copy and the footer are not controls. */
export const CONTROL_SELECTOR = [
  "button",
  "[role=button]",
  "[role=tab]",
  "[role=switch]",
  "select",
  "textarea",
  "input:not([type=hidden]):not([type=checkbox]):not([type=radio])",
  "a[class*=btn]",
  "a[class*=button]",
  "a.inline-flex",
].join(",");

// ---------------------------------------------------------------- overlays

export const OVERLAY_RADIUS = 12;

// ---------------------------------------------------------------- typography

/** Headings and anything named like a title must wrap, never ellipsis or line-clamp. */
export const TITLE_SELECTOR = "h1,h2,h3,h4,h5,h6,[class*=title]";

// ---------------------------------------------------------------- colour

/** Locked palette: grey only. */
export const COLOUR_TOKENS = {
  ink: [17, 17, 17],
  paper: [244, 244, 244],
  white: [255, 255, 255],
} as const;

/**
 * Documented allowlist on top of the tokens. Each entry needs a reason.
 * alphaOfTokens: the tokens at any opacity (ink at 60% for muted text, white at 80% on photos).
 */
export const COLOUR_POLICY = {
  alphaOfTokens: true,
  allowlist: [
    {
      rgb: [0, 0, 0] as const,
      alphaOnly: true,
      why: "Black scrims and photo gradients at partial opacity",
    },
  ],
};

// ---------------------------------------------------------------- spacing scale

/** margin, padding and gap must come from this scale (the --space-* tokens in src/styles.css:109-115, plus 0). */
export const SPACING_SCALE = [0, 4, 8, 12, 16, 24, 32, 48];

/** Small documented allowlist. Anything else is drift. */
export const SPACING_ALLOWLIST: { value: number; why: string }[] = [
  { value: 64, why: "Hero spacing, allowed by proposed-rule.md" },
  { value: 96, why: "Hero spacing, allowed by proposed-rule.md" },
  { value: 1, why: "Hairline offsets (border compensation)" },
  { value: 2, why: "Focus-ring and hairline offsets" },
];

export const SPACING_PROPS = [
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "rowGap",
  "columnGap",
] as const;

// ---------------------------------------------------------------- selectors the measurements rely on

export const SELECTORS = {
  appBar: "header, .native-header, .web-header, .echo-bar, .you-bar",
  wordmark: ".web-header [class*=wordmark], .echo-wordmark",
  tabBar: ".tab-bar, nav[class*=tab-bar]",
  main: "#native-main, main",
  footer: ".site-footer",
  overlayCandidates:
    "[role=dialog],[role=alertdialog],[data-vaul-drawer],.look-sheet,.consent-dialog,[class*=sheet]:not([class*=scrim]),[class*=modal]",
  pin: ".tag-pin",
  /** Content that changes with the live feed, masked only when the target is the live site. */
  liveDynamicMask:
    ".echo-title, .echo-kicker, .echo-meta, .wide-grid, main .grid, .look-plate-title, .look-plate-kicker, .follow-text, [class*=creator-name], [class*=count]",
};

// ---------------------------------------------------------------- the rules

export type RuleId =
  | "gutter"
  | "logo-edge"
  | "page-top"
  | "title-gap"
  | "footer-gap"
  | "below-footer"
  | "tabbar-clearance"
  | "grid-gap"
  | "sheet-padding"
  | "overlay-radius"
  | "control-size"
  | "control-radius"
  | "title-ellipsis"
  | "colour"
  | "spacing-scale";

export const RULE_TEXT: Record<RuleId, string> = {
  gutter:
    "Side gutter is 16 phone / 24 tablet / 32 desktop (80 at 1440, the 1344px container); reading pages use the 680px column",
  "logo-edge": "Content left edge equals the header logo's left edge",
  "page-top": "First line sits 12 below the app bar on phone, 32 on tablet and desktop",
  "title-gap": "Title to first content is 16",
  "footer-gap": "Footer links start 24 below the last content on phone, 48 on tablet and desktop",
  "below-footer": "Nothing sits below the footer",
  "tabbar-clearance": "Nothing is hidden under the phone tab bar",
  "grid-gap": "Look grid gap is 16 phone and tablet, 24 desktop",
  "sheet-padding": "Sheet and modal padding is 16 phone, 24 tablet and desktop",
  "overlay-radius": "Sheets, modals and popovers use radius 12",
  "control-size": "Every button or control is at least 44px tall",
  "control-radius": "Boxed controls use radius 12; circles only on pins",
  "title-ellipsis": "Titles wrap and never ellipsis or line-clamp",
  colour: "Only #111, #F4F4F4 and white (and documented allowlist)",
  "spacing-scale": "margin, padding and gap come from 0/4/8/12/16/24/32/48 (plus the allowlist)",
};

/**
 * title-gap is implemented but off: a creator name with its @handle under it is one title
 * group, and the audit only flagged V19. Turn it on once "title group" has a selector.
 */
export const PAGE_RULES: RuleId[] = [
  "gutter",
  "logo-edge",
  "page-top",
  "footer-gap",
  "below-footer",
  "tabbar-clearance",
  "grid-gap",
  "control-size",
  "control-radius",
  "title-ellipsis",
  "colour",
  "spacing-scale",
];

export const OVERLAY_RULES: RuleId[] = [
  "sheet-padding",
  "overlay-radius",
  "control-size",
  "control-radius",
  "title-ellipsis",
  "colour",
  "spacing-scale",
];
