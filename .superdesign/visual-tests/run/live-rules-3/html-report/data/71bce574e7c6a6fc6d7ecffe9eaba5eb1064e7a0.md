# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rules.phone-390.spec.ts >> rules @ phone-390 >> Privacy choices >> spacing-scale · privacy-choices
- Location: e2e/visual/rules.ts:62:11

# Error details

```
Error: Known issue(s) V14, S01 still present:
- Privacy choices @ phone-390: off-scale spacing 10px (marginTop) on 1 element(s), e.g. div.consent-segments
- Privacy choices @ phone-390: off-scale spacing 14px (paddingTop, paddingRight, paddingBottom, paddingLeft) on 8 element(s), e.g. div.consent-option
- Privacy choices @ phone-390: off-scale spacing 20px (paddingTop, paddingRight, paddingLeft) on 3 element(s), e.g. div.consent-dialog.consent-dialog-sheet
```

# Test source

```ts
  1   | /**
  2   |  * Rule layer. One test per (viewport, surface, rule). Each surface is opened
  3   |  * and measured once in beforeAll; the rule tests only read those numbers.
  4   |  *
  5   |  * Known issues (known-issues.ts) are marked with test.fail(): the suite stays
  6   |  * green while they are present, an issue that gets fixed shows up as an
  7   |  * "unexpected pass" (red) until its entry is removed, and any violation that is
  8   |  * not in the map fails the test as new drift.
  9   |  */
  10  | import { mkdirSync, writeFileSync } from "node:fs";
  11  | import { join } from "node:path";
  12  | import { test, type TestInfo } from "@playwright/test";
  13  | import { OVERLAY_RULES, PAGE_RULES, RULE_TEXT, VIEWPORTS, type ViewportKey } from "./design-rules.ts";
  14  | import { evaluateRule, measureSurface, openSurface, prepareContext, type SurfaceFacts } from "./helpers.ts";
  15  | import { DEBT_IDS, covers, knownFor } from "./known-issues.ts";
  16  | import { surfacesFor, targetEnv } from "./surfaces.ts";
  17  | 
  18  | export function defineRuleTests(vpKey: ViewportKey): void {
  19  |   const vp = VIEWPORTS[vpKey];
  20  |   test.describe("rules @ " + vpKey, () => {
  21  |     for (const surface of surfacesFor(process.env.BASE_URL)) {
  22  |       test.describe(surface.label, () => {
  23  |         let facts: SurfaceFacts | undefined;
  24  |         let openError: string | undefined;
  25  | 
  26  |         test.beforeAll(async ({ browser }, testInfo: TestInfo) => {
  27  |           testInfo.setTimeout(120_000);
  28  |           const context = await browser.newContext({
  29  |             baseURL: testInfo.project.use.baseURL,
  30  |             locale: testInfo.project.use.locale,
  31  |             timezoneId: testInfo.project.use.timezoneId,
  32  |             colorScheme: "light",
  33  |             reducedMotion: "reduce",
  34  |             viewport: { width: vp.width, height: vp.height },
  35  |             isMobile: vp.isMobile,
  36  |             hasTouch: vp.hasTouch,
  37  |             deviceScaleFactor: 1,
  38  |           });
  39  |           try {
  40  |             await prepareContext(context);
  41  |             const page = await context.newPage();
  42  |             await openSurface(page, surface, vp);
  43  |             facts = await measureSurface(page, surface);
  44  |             // Debug: VISUAL_FACTS_DIR=dir dumps the raw measurements per surface and viewport.
  45  |             if (process.env.VISUAL_FACTS_DIR) {
  46  |               mkdirSync(process.env.VISUAL_FACTS_DIR, { recursive: true });
  47  |               writeFileSync(join(process.env.VISUAL_FACTS_DIR, surface.key + "." + vpKey + ".json"), JSON.stringify(facts, null, 1));
  48  |             }
  49  |           } catch (e) {
  50  |             openError = String(e instanceof Error ? e.message : e).split("\n")[0];
  51  |           } finally {
  52  |             await context.close();
  53  |           }
  54  |         });
  55  | 
  56  |         const rules = (surface.kind === "overlay" ? OVERLAY_RULES : PAGE_RULES).filter((rule) => {
  57  |           const skip = surface.skip?.[rule];
  58  |           return !(skip && (!skip.viewports || skip.viewports.includes(vpKey)));
  59  |         });
  60  | 
  61  |         for (const rule of rules) {
  62  |           test(rule + " · " + surface.key, async ({}, testInfo) => {
  63  |             testInfo.annotations.push({ type: "rule", description: RULE_TEXT[rule] });
  64  |             if (!facts) throw new Error(surface.label + " @ " + vpKey + ": the page could not be opened or measured (" + openError + ")");
  65  |             const violations = evaluateRule(rule, surface, vp, facts);
  66  |             const known = knownFor(rule, surface.key, vpKey, targetEnv(testInfo.project.use.baseURL));
  67  |             const uncovered = violations.filter((v) => !known.some((k) => covers(k, v)));
  68  |             const stale = known.filter((k) => !violations.some((v) => covers(k, v)));
  69  |             await testInfo.attach("vt-result", {
  70  |               body: JSON.stringify({
  71  |                 rule,
  72  |                 surface: surface.key,
  73  |                 label: surface.label,
  74  |                 viewport: vpKey,
  75  |                 violations,
  76  |                 known: known.map((k) => k.id),
  77  |                 uncovered,
  78  |                 stale: stale.map((k) => k.id),
  79  |               }),
  80  |               contentType: "application/json",
  81  |             });
  82  |             if (uncovered.length) {
  83  |               throw new Error("New design-rule drift (" + RULE_TEXT[rule] + "):\n- " + uncovered.map((v) => v.message).join("\n- "));
  84  |             }
  85  |             if (known.length) {
  86  |               for (const k of known) testInfo.annotations.push({ type: "known-issue", description: k.id + ": " + k.todo });
  87  |               test.fail(true, "Known issue " + known.map((k) => k.id).join(", ") + " (known-issues.ts)");
  88  |               // A known entry that no longer reproduces lets the test pass, which test.fail turns red:
  89  |               // the issue is fixed, so delete its entry from known-issues.ts.
  90  |               const env = targetEnv(testInfo.project.use.baseURL);
  91  |               if (stale.some((k) => !(env === "local" && DEBT_IDS.has(k.id)))) return;
> 92  |               throw new Error("Known issue(s) " + known.map((k) => k.id).join(", ") + " still present:\n- " + violations.map((v) => v.message).join("\n- "));
      |                     ^ Error: Known issue(s) V14, S01 still present:
  93  |             }
  94  |           });
  95  |         }
  96  |       });
  97  |     }
  98  |   });
  99  | }
  100 | 
```