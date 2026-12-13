/**
 * Known design-rule violations on main (live v2.5.90, 13 Dec 2026), tied to audit IDs.
 *
 *   PV..     profile pass IDs (proposed-rule.md PV01-PV38) are cross-referenced in the todo text; guest-reachable ones only
 *   V01-V19  spacing audit, /workspace/spacing-audit/proposed-rule.md (file:line fixes in each todo)
 *   R01      radius audit: overlays at 24, rule is 12
 *   K01-K06  controls under 44px or off radius 12 (locked design system)
 *   T01      title ellipsis in the phone top bar
 *   C01      off-palette greys, listed per surface
 *   S01      off-scale spacing values not covered by a V item, listed per surface
 *
 * While an entry reproduces, its test is marked test.fail() and the suite stays
 * green. When a fix lands, the entry stops matching and its test "unexpectedly
 * passes" (red); the summary names the entry to delete. A violation no entry
 * covers fails as new drift.
 *
 * Matching: same rule, the surface and viewport are listed in at, then the
 * measured value is in values (±1px, or the exact colour hex) and the target
 * matches target. Keep entries narrow so new drift on the same page still fails.
 * This file was generated from the first live run and then reviewed by hand.
 */
import { TOLERANCE_PX, type RuleId, type ViewportKey } from "./design-rules.ts";
import type { Violation } from "./helpers.ts";
import type { SurfaceKey } from "./surfaces.ts";

export interface KnownIssue {
  id: string;
  rule: RuleId;
  /** Where it reproduces: surface -> viewports ("all" = the four widths). */
  at: Partial<Record<SurfaceKey, ViewportKey[] | "all">>;
  /** Measured values this entry tolerates. Omit to cover any value. */
  values?: (number | string)[];
  /** Only violations whose target (element) matches. */
  target?: RegExp;
  /** Omit = both. "live" = only reproduces on thelooktag.com; "local" = only on a fresh local build. */
  env?: "live" | "local";
  todo: string;
}

export const KNOWN_ISSUES: KnownIssue[] = [
  {
    id: "V01",
    rule: "gutter",
    at: {
      creator: ["desktop-1440"],
      "creator-missing": ["desktop-1440"],
      "not-found": ["desktop-1440"],
      rank: ["desktop-1440"],
      "houses-off": ["desktop-1440"],
    },
    values: [112],
    // TODO(V01): Content edge 112 at 1440, should be 80 like the header logo. src/styles.css:5181-5188, 5414-5416: .native-main max-width 84rem, padding 32px 32px 0 at >=1024.
    todo: "[also PV09/PV10/PV31, profile pass] Content edge 112 at 1440, should be 80 like the header logo. src/styles.css:5181-5188, 5414-5416: .native-main max-width 84rem, padding 32px 32px 0 at >=1024.",
  },
  {
    id: "V01",
    rule: "logo-edge",
    at: {
      creator: ["desktop-1440"],
      "creator-missing": ["desktop-1440"],
      "not-found": ["desktop-1440"],
      rank: ["desktop-1440"],
      "houses-off": ["desktop-1440"],
    },
    values: [112],
    // TODO(V01): Same fix as V01 gutter: .native-main max-width 84rem so the edge is 80.
    todo: "[also PV09/PV10/PV31, profile pass] Same fix as V01 gutter: .native-main max-width 84rem so the edge is 80.",
  },
  {
    id: "V01",
    rule: "spacing-scale",
    at: {
      creator: ["desktop-1194", "desktop-1440"],
      "creator-missing": ["desktop-1194", "desktop-1440"],
      privacy: ["desktop-1194", "desktop-1440"],
      terms: ["desktop-1194", "desktop-1440"],
      about: ["desktop-1194", "desktop-1440"],
      "not-found": ["desktop-1194", "desktop-1440"],
      rank: ["desktop-1194", "desktop-1440"],
      "houses-off": ["desktop-1194", "desktop-1440"],
    },
    values: [36, 80],
    // TODO(V01): .native-main padding 2.25rem 2rem 5rem (36 / 80) at >=1024. src/styles.css:5414-5416 -> 32px 32px 0.
    todo: "[also PV09/PV10/PV31, profile pass] .native-main padding 2.25rem 2rem 5rem (36 / 80) at >=1024. src/styles.css:5414-5416 -> 32px 32px 0.",
  },
  {
    id: "V02",
    rule: "gutter",
    at: { privacy: ["phone-390"] },
    values: [36, 42, 44],
    // TODO(V02): Privacy text at 36 on phone (double padding). src/components/consent/consent.css:369-372: .privacy-article padding 0.
    todo: "Privacy text at 36 on phone (double padding). src/components/consent/consent.css:369-372: .privacy-article padding 0.",
  },
  {
    id: "V03",
    rule: "gutter",
    at: { you: ["desktop-1194", "desktop-1440"] },
    values: [24, 48],
    // TODO(V03): You tabs and card off the page gutter. src/styles.css:5584-5588, 2199-2202: .you-home padding 32px 24px 0 (32px 32px 0 at >=1024), .you-switch margin 0 0 24px.
    todo: "[also PV14/PV15/PV16, profile pass] You tabs and card off the page gutter. src/styles.css:5584-5588, 2199-2202: .you-home padding 32px 24px 0 (32px 32px 0 at >=1024), .you-switch margin 0 0 24px.",
  },
  {
    id: "V03",
    rule: "logo-edge",
    at: { you: ["desktop-1194", "desktop-1440"] },
    values: [24, 48],
    // TODO(V03): Same fix as V03 gutter.
    todo: "[also PV14/PV15/PV16, profile pass] Same fix as V03 gutter.",
  },
  {
    id: "V03",
    rule: "page-top",
    at: { you: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [0, 8],
    // TODO(V03): You content 8 (or 0) under the bar on tablet/desktop. src/styles.css:5587 .you-home padding-top -> 32px.
    todo: "[also PV14/PV15/PV16, profile pass] You content 8 (or 0) under the bar on tablet/desktop. src/styles.css:5587 .you-home padding-top -> 32px.",
  },
  {
    id: "V04",
    rule: "footer-gap",
    at: {
      home: ["tablet-834", "desktop-1194", "desktop-1440"],
      echo: ["tablet-834", "desktop-1194", "desktop-1440"],
      look: ["tablet-834", "desktop-1194", "desktop-1440"],
      creator: ["tablet-834", "desktop-1194", "desktop-1440"],
      "creator-missing": ["tablet-834", "desktop-1194", "desktop-1440"],
      create: ["tablet-834", "desktop-1194", "desktop-1440"],
      privacy: "all",
      you: ["tablet-834", "desktop-1194", "desktop-1440"],
      terms: ["tablet-834", "desktop-1194", "desktop-1440"],
      about: ["tablet-834", "desktop-1194", "desktop-1440"],
      "not-found": ["tablet-834", "desktop-1194", "desktop-1440"],
      rank: ["tablet-834", "desktop-1194", "desktop-1440"],
      "houses-off": ["tablet-834", "desktop-1194", "desktop-1440"],
      "house-off": ["tablet-834", "desktop-1194", "desktop-1440"],
    },
    values: [24, 27, 72, 88, 96],
    // TODO(V04): Last content to footer should be 24 phone / 48 tablet+desktop. src/styles.css:9294-9299 .site-footer margin-top 24px at >=768; containers padding-bottom 0.
    todo: "[also PV11/PV18, profile pass] Last content to footer should be 24 phone / 48 tablet+desktop. src/styles.css:9294-9299 .site-footer margin-top 24px at >=768; containers padding-bottom 0.",
  },
  {
    id: "V04",
    rule: "below-footer",
    at: {
      creator: ["tablet-834", "desktop-1194", "desktop-1440"],
      "creator-missing": ["tablet-834", "desktop-1194", "desktop-1440"],
      create: ["desktop-1194", "desktop-1440"],
      privacy: ["tablet-834", "desktop-1194", "desktop-1440"],
      terms: ["tablet-834", "desktop-1194", "desktop-1440"],
      about: ["tablet-834", "desktop-1194", "desktop-1440"],
      "not-found": ["tablet-834", "desktop-1194", "desktop-1440"],
      rank: ["tablet-834", "desktop-1194", "desktop-1440"],
      "houses-off": ["tablet-834", "desktop-1194", "desktop-1440"],
    },
    values: [48, 72, 80],
    // TODO(V04): 72-80px of container padding under the footer on tablet/desktop. src/styles.css:5187, 5415, 6030, 6035, 5587: padding-bottom 0.
    todo: "[also PV11/PV18, profile pass] 72-80px of container padding under the footer on tablet/desktop. src/styles.css:5187, 5415, 6030, 6035, 5587: padding-bottom 0.",
  },
  {
    id: "V04",
    rule: "spacing-scale",
    at: {
      home: ["desktop-1194", "desktop-1440"],
      echo: ["phone-390", "desktop-1194", "desktop-1440"],
      look: ["desktop-1194", "desktop-1440"],
      creator: ["tablet-834"],
      "creator-missing": ["tablet-834"],
      privacy: ["tablet-834"],
      terms: ["tablet-834"],
      about: ["tablet-834"],
      "not-found": ["tablet-834"],
      rank: ["tablet-834"],
      "houses-off": ["tablet-834"],
    },
    values: [72],
    // TODO(V04): Container bottom padding 72 / 80 (wide-wrap, native-main, echo-lane-flow). Footer owns the bottom spacing; set to 0.
    todo: "[also PV11/PV18, profile pass] Container bottom padding 72 / 80 (wide-wrap, native-main, echo-lane-flow). Footer owns the bottom spacing; set to 0.",
  },
  {
    id: "V05",
    rule: "gutter",
    at: { home: ["phone-390"] },
    values: [24],
    // TODO(V05): Phone Home copy at 24, should be 16. src/styles.css:3527, 3864: .echo-bar and .echo-meta padding 16px sides.
    todo: "Phone Home copy at 24, should be 16. src/styles.css:3527, 3864: .echo-bar and .echo-meta padding 16px sides.",
  },
  {
    id: "V06",
    rule: "gutter",
    at: { look: ["phone-390"] },
    values: [20],
    // TODO(V06): Phone look kicker, title and Shop at 20 while Back/Share/Save sit at 16. src/styles.css:4063-4066 .look-plate-meta padding 24px 16px 16px.
    todo: "Phone look kicker, title and Shop at 20 while Back/Share/Save sit at 16. src/styles.css:4063-4066 .look-plate-meta padding 24px 16px 16px.",
  },
  {
    id: "V07",
    rule: "gutter",
    at: {
      privacy: ["tablet-834", "desktop-1194", "desktop-1440"],
      terms: ["tablet-834", "desktop-1194", "desktop-1440"],
      about: ["tablet-834", "desktop-1194", "desktop-1440"],
    },
    values: [97, 105, 125.3, 277, 285, 305.3, 400, 408, 428.3],
    // TODO(V07): Legal pages: one 680px reading column, no inner padding. src/components/legal/legal-page.tsx:37 max-w-[42.5rem]; consent.css:370-372 .privacy-article padding 0.
    todo: "Legal pages: one 680px reading column, no inner padding. src/components/legal/legal-page.tsx:37 max-w-[42.5rem]; consent.css:370-372 .privacy-article padding 0.",
  },
  {
    id: "V08",
    rule: "page-top",
    at: {
      home: ["tablet-834", "desktop-1194", "desktop-1440"],
      echo: ["tablet-834", "desktop-1194", "desktop-1440"],
    },
    values: [14],
    // TODO(V08): Home/Echo title 14-15 below the bar, should be 32. src/styles.css:6039-6043 .wide-pagehd height auto; padding 32px 0 24px.
    todo: "Home/Echo title 14-15 below the bar, should be 32. src/styles.css:6039-6043 .wide-pagehd height auto; padding 32px 0 24px.",
  },
  {
    id: "V09",
    rule: "page-top",
    at: {
      creator: ["desktop-1194", "desktop-1440"],
      "creator-missing": ["desktop-1194", "desktop-1440"],
      "not-found": ["desktop-1194", "desktop-1440"],
      rank: ["desktop-1194", "desktop-1440"],
      "houses-off": ["desktop-1194", "desktop-1440"],
    },
    values: [36, 37],
    // TODO(V09): Title 36 below the bar on desktop, should be 32. src/styles.css:5414-5416 padding-top 32px.
    todo: "[also PV09/PV10/PV31, profile pass] Title 36 below the bar on desktop, should be 32. src/styles.css:5414-5416 padding-top 32px.",
  },
  {
    id: "V10",
    rule: "page-top",
    at: { privacy: "all", terms: "all", about: "all" },
    values: [24, 36, 44, 48, 56, 60],
    // TODO(V10): Legal titles 24-60 below the bar. legal-page.tsx:37 drop py-6; consent.css:372 drop 8px top padding.
    todo: "Legal titles 24-60 below the bar. legal-page.tsx:37 drop py-6; consent.css:372 drop 8px top padding.",
  },
  {
    id: "V11",
    rule: "grid-gap",
    at: { creator: "all" },
    values: [12],
    // TODO(V11): Creator grid gap 12. src/routes/@{$username}.tsx:77: gap-4 lg:gap-6.
    todo: "[also PV08, profile pass] Creator grid gap 12. src/routes/@{$username}.tsx:77: gap-4 lg:gap-6.",
  },
  {
    id: "V12",
    rule: "gutter",
    at: { create: ["tablet-834"] },
    values: [257],
    // TODO(V12): Create at 834 is a 320px centred column. src/styles.css:5384-5386, 5496-5501: drop the 28rem/32rem caps on tablet.
    todo: "Create at 834 is a 320px centred column. src/styles.css:5384-5386, 5496-5501: drop the 28rem/32rem caps on tablet.",
  },
  {
    id: "V12",
    rule: "logo-edge",
    at: { create: ["tablet-834"] },
    values: [257],
    // TODO(V12): Same fix as V12 gutter.
    todo: "Same fix as V12 gutter.",
  },
  {
    id: "V12",
    rule: "page-top",
    at: { create: ["tablet-834"] },
    values: [0],
    // TODO(V12): Create column at 834 starts flush under the bar (same fix as V12).
    todo: "Create column at 834 starts flush under the bar (same fix as V12).",
  },
  {
    id: "V13",
    rule: "page-top",
    at: { create: ["desktop-1194", "desktop-1440"] },
    values: [24],
    // TODO(V13): Create card inset by .create-entry padding on web. src/styles.css:1583-1588, 5712-5714: html:not(.native-app) .create-entry { padding: 0 }.
    todo: "Create card inset by .create-entry padding on web. src/styles.css:1583-1588, 5712-5714: html:not(.native-app) .create-entry { padding: 0 }.",
  },
  {
    id: "V14",
    rule: "sheet-padding",
    at: { "signin-sheet": "all", "feedback-sheet": "all", "privacy-choices": "all" },
    values: [20, 28],
    // TODO(V14): Sheets inset 20 (sign-in, feedback) and 28 (privacy modal). src/components/ui/drawer.tsx:72, 79 px-4 md:px-6; consent.css:238, 272 padding 12px 16px 16px / 24px.
    todo: "Sheets inset 20 (sign-in, feedback) and 28 (privacy modal). src/components/ui/drawer.tsx:72, 79 px-4 md:px-6; consent.css:238, 272 padding 12px 16px 16px / 24px.",
  },
  {
    id: "V14",
    rule: "spacing-scale",
    at: {
      "signin-sheet": "all",
      "feedback-sheet": "all",
      "privacy-choices": "all",
      "shop-sheet": "all",
    },
    values: [20, 28],
    // TODO(V14): Sheet padding 20 / 28 (same fix as V14 sheet-padding).
    todo: "Sheet padding 20 / 28 (same fix as V14 sheet-padding).",
  },
  {
    id: "V15",
    rule: "page-top",
    at: { you: ["phone-390"] },
    values: [8],
    // TODO(V15): Phone You tabs 8 under the bar. src/styles.css:2202 .you-switch margin 12px 16px 24px.
    todo: "[also PV14, profile pass] Phone You tabs 8 under the bar. src/styles.css:2202 .you-switch margin 12px 16px 24px.",
  },
  {
    id: "V16",
    rule: "spacing-scale",
    at: { privacy: "all" },
    values: [20, 28],
    // TODO(V16): Privacy h2 margin 28 and contents card margin 20. consent.css:392, 402, 404 -> 32 / 24 / 16.
    todo: "Privacy h2 margin 28 and contents card margin 20. consent.css:392, 402, 404 -> 32 / 24 / 16.",
  },
  {
    id: "V17",
    rule: "below-footer",
    at: {
      creator: ["phone-390"],
      "creator-missing": ["phone-390"],
      privacy: ["phone-390"],
      terms: ["phone-390"],
      about: ["phone-390"],
      "not-found": ["phone-390"],
      rank: ["phone-390"],
      "houses-off": ["phone-390"],
    },
    values: [20],
    // TODO(V17): Phone footer ends 20 above the tab bar. src/styles.css:3481 .native-main padding 12px 16px 0.
    todo: "[also PV11, profile pass] Phone footer ends 20 above the tab bar. src/styles.css:3481 .native-main padding 12px 16px 0.",
  },
  {
    id: "V17",
    rule: "spacing-scale",
    at: {
      creator: ["phone-390"],
      "creator-missing": ["phone-390"],
      privacy: ["phone-390"],
      terms: ["phone-390"],
      about: ["phone-390"],
      "not-found": ["phone-390"],
      rank: ["phone-390"],
      "houses-off": ["phone-390"],
    },
    values: [20],
    // TODO(V17): .native-main padding-bottom 1.25rem (20) on phone (same fix as V17).
    todo: "[also PV11, profile pass] .native-main padding-bottom 1.25rem (20) on phone (same fix as V17).",
  },
  {
    id: "V18",
    rule: "page-top",
    at: { "house-off": "all" },
    values: [17, 49],
    // TODO(V18): /house kicker 17 / 49 below the bar. src/styles.css:8862-8865, 8893-8895: .house-body padding-top 32px, .house-apply 0.
    todo: "/house kicker 17 / 49 below the bar. src/styles.css:8862-8865, 8893-8895: .house-body padding-top 32px, .house-apply 0.",
  },
  {
    id: "V19",
    rule: "spacing-scale",
    at: { "houses-off": "all" },
    values: [5.6],
    // TODO(V19): Houses-off title to Back to Looks 5.6. src/styles.css:7332 .house-exit margin-top 16px.
    todo: "[also PV12, profile pass] Houses-off title to Back to Looks 5.6. src/styles.css:7332 .house-exit margin-top 16px.",
  },
  {
    id: "R01",
    rule: "overlay-radius",
    at: {
      "signin-sheet": "all",
      "feedback-sheet": "all",
      "privacy-choices": "all",
      "shop-sheet": "all",
    },
    values: [24],
    // TODO(R01): Overlay radius 24, rule is 12 (radius audit 13 Dec 2026): drawer.tsx:58 rounded-t-xl, consent sheet/modal, styles.css:4343 .look-sheet var(--radius-xl).
    todo: "[also PV36, profile pass] Overlay radius 24, rule is 12 (radius audit 13 Dec 2026): drawer.tsx:58 rounded-t-xl, consent sheet/modal, styles.css:4343 .look-sheet var(--radius-xl).",
  },
  {
    id: "K01",
    rule: "control-size",
    at: {
      home: "all",
      echo: "all",
      look: "all",
      creator: "all",
      "creator-missing": "all",
      create: "all",
      you: "all",
      privacy: "all",
      terms: "all",
      about: "all",
      "not-found": "all",
      rank: "all",
      "houses-off": "all",
      "house-off": "all",
    },
    target: /consent-footer-choice|site-footer-feedback/,
    // TODO(K01): Footer text buttons Privacy choices / Send feedback are 19.5px tall. Give them a 44px hit area (min-height 44, inline-flex).
    todo: "Footer text buttons Privacy choices / Send feedback are 19.5px tall. Give them a 44px hit area (min-height 44, inline-flex).",
  },
  {
    id: "K02",
    rule: "control-size",
    at: { home: "all" },
    target: /echo-less/,
    // TODO(K02): Home .echo-less button is 18px (36 at 1440). Make it a 44px control.
    todo: "Home .echo-less button is 18px (36 at 1440). Make it a 44px control.",
  },
  {
    id: "K03",
    rule: "control-size",
    at: { look: "all" },
    target: /tag-pin/,
    // TODO(K03): DECISION: pins are 28px circles. Either exempt .tag-pin from the 44 rule in design-rules.ts or give pins a 44px hit area.
    todo: "DECISION: pins are 28px circles. Either exempt .tag-pin from the 44 rule in design-rules.ts or give pins a 44px hit area.",
  },
  {
    id: "K04",
    rule: "control-size",
    at: { creator: "all" },
    target: /house-ghost/,
    // TODO(K04): Creator Share uses the 36px .house-ghost button. Use the 44px outline profile button (@{$username}.tsx:75).
    todo: "[also PV04, profile pass] Creator Share uses the 36px .house-ghost button. Use the 44px outline profile button (@{$username}.tsx:75).",
  },
  {
    id: "K05",
    rule: "control-size",
    at: { you: ["phone-390"] },
    target: /you-switch-item/,
    // TODO(K05): Phone You switch tabs are 32px tall. 44px controls.
    todo: "[also PV38/PV14, profile pass] Phone You switch tabs are 32px tall. 44px controls.",
  },
  {
    id: "K05",
    rule: "control-radius",
    at: { you: "all" },
    target: /you-switch-item|you-feedback/,
    // TODO(K05): You switch is a 999px pill on phone and radius 0 on web; Send feedback radius 0. styles.css:2199 -> radius 12.
    todo: "[also PV38/PV14, profile pass] You switch is a 999px pill on phone and radius 0 on web; Send feedback radius 0. styles.css:2199 -> radius 12.",
  },
  {
    id: "K06",
    rule: "control-radius",
    at: { "feedback-sheet": "all" },
    target: /^button$/,
    // TODO(K06): Feedback type chips are radius 999 (missed in PR #252 QA). Radius 12.
    todo: "Feedback type chips are radius 999 (missed in PR #252 QA). Radius 12.",
  },
  {
    id: "T01",
    rule: "title-ellipsis",
    at: {
      creator: ["phone-390"],
      privacy: ["phone-390"],
      terms: ["phone-390"],
      about: ["phone-390"],
      "not-found": ["phone-390"],
      "houses-off": ["phone-390"],
    },
    target: /native-header-title/,
    // TODO(T01): Phone top-bar title .native-header-title truncates with an ellipsis (long creator names get cut). Let it wrap to 2 lines.
    todo: "Phone top-bar title .native-header-title truncates with an ellipsis (long creator names get cut). Let it wrap to 2 lines.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { home: "all" },
    values: ["#6b6b6b", "#d4d4d4", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { home: ["phone-390"] },
    values: ["#5f5f5f"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { echo: "all" },
    values: ["#6b6b6b", "#d4d4d4", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { echo: ["phone-390"] },
    values: ["#5f5f5f"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { look: "all" },
    values: ["#141414", "#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { look: ["phone-390"] },
    values: ["#5f5f5f"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { look: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: ["#ececec", "#f0f0f0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { creator: "all" },
    values: ["#6b6b6b", "#e0e0e0", "#ececec"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "creator-missing": "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { create: "all" },
    values: ["#6b6b6b", "#dfdfdf", "#ececec"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { create: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: ["#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { you: ["phone-390"] },
    values: ["#5f5f5f", "#ececec"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { you: "all" },
    values: ["#6b6b6b", "#e0e0e0", "#e8e8e8"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { privacy: "all" },
    values: ["#2b2b2b", "#6b6b6b", "#e0e0e0", "#ececec", "#f0f0f0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { terms: "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { about: "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "not-found": "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { rank: "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "houses-off": "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "house-off": ["phone-390"] },
    values: ["#dfdfdf"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "house-off": "all" },
    values: ["#6b6b6b"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "house-off": ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: ["#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "signin-sheet": ["phone-390", "tablet-834"] },
    values: ["#e2e2e4"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "signin-sheet": "all" },
    values: ["#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "feedback-sheet": ["phone-390", "tablet-834"] },
    values: ["#e2e2e4"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "feedback-sheet": "all" },
    values: ["#5f5f5f", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "privacy-choices": "all" },
    values: ["#4a4a4a", "#6b6b6b", "#e0e0e0"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "C01",
    rule: "colour",
    at: { "shop-sheet": "all" },
    values: ["#6b6b6b", "#e0e0e0", "#ececec"],
    // TODO(C01): Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.
    todo: "Off-palette greys (locked palette is #111 / #F4F4F4 / white). Replace with tokens, then remove the value here. See proposed-rule.md 'Locked-rule issues'.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { home: ["phone-390"] },
    values: [6, 10, 92, 192],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { home: "all" },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { home: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [5.6],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { echo: "all" },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { look: ["phone-390"] },
    values: [6.4, 17.6],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { look: "all" },
    values: [13.6, 20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { creator: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { create: "all" },
    values: [5.6, 20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "creator-missing": ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { you: ["phone-390"] },
    values: [5.6, 14],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { you: "all" },
    values: [6.4, 13.6, 20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { privacy: "all" },
    values: [6],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { terms: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { rank: ["phone-390"] },
    values: [5.6],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { rank: "all" },
    values: [10],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { rank: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { rank: ["tablet-834"] },
    values: [28],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { about: ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "not-found": ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "house-off": "all" },
    values: [5.6, 13.6, 20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "houses-off": ["tablet-834", "desktop-1194", "desktop-1440"] },
    values: [20],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "feedback-sheet": "all" },
    values: [5.6, 14.4],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "privacy-choices": "all" },
    values: [10, 14],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "S01",
    rule: "spacing-scale",
    at: { "shop-sheet": "all" },
    values: [5.6],
    // TODO(S01): Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.
    todo: "Off-scale spacing values in CSS (194 of 665 declarations in src/styles.css are off the --space-* scale). Move to the scale, then remove the value here.",
  },
  {
    id: "L01",
    rule: "colour",
    at: { home: "all", echo: "all" },
    env: "local",
    values: ["#ececec"],
    // TODO(L01): Local build only: a fresh database has Houses switched on, which adds .wide-beat (#ececec) to Home. Live has Houses off. Goes away with the C01 palette cleanup.
    todo: "Local build only: Houses default to ON in a fresh database, which adds .wide-beat (#ececec) to Home; live has Houses off. Goes away with the C01 palette cleanup.",
  },
  {
    id: "L01",
    rule: "spacing-scale",
    at: { home: "all", echo: "all" },
    env: "local",
    values: [14.4],
    // TODO(L01): Local build only: .style-frame-copy padding 14.4 (Houses on). Move to the --space scale.
    todo: "Local build only: .style-frame-copy padding 14.4 (Houses on). Move to the --space scale.",
  },
];

/**
 * Palette and scale debt lists (C01, S01, L01) are per-surface value lists. A fresh local database renders a
 * few elements differently from live (no real photos, Houses on), so on a local run a value that does not
 * reproduce is not reported as fixed. On live it is.
 */
export const DEBT_IDS = new Set(["C01", "S01", "L01"]);

export function knownFor(
  rule: RuleId,
  surface: SurfaceKey,
  vp: ViewportKey,
  env: "live" | "local",
): KnownIssue[] {
  return KNOWN_ISSUES.filter((k) => {
    if (k.rule !== rule) return false;
    if (k.env && k.env !== env) return false;
    const where = k.at[surface];
    return where === "all" || (Array.isArray(where) && where.includes(vp));
  });
}

export function covers(k: KnownIssue, v: Violation): boolean {
  if (k.rule !== v.rule) return false;
  if (k.target && !k.target.test(v.target)) return false;
  if (!k.values) return true;
  return k.values.some((x) =>
    typeof x === "number" && typeof v.value === "number"
      ? Math.abs(x - v.value) <= TOLERANCE_PX
      : String(x).toLowerCase() === String(v.value).toLowerCase(),
  );
}
