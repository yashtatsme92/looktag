/**
 * Rule layer. One test per (viewport, surface, rule). Each surface is opened
 * and measured once in beforeAll; the rule tests only read those numbers.
 *
 * Known issues (known-issues.ts) are marked with test.fail(): the suite stays
 * green while they are present, an issue that gets fixed shows up as an
 * "unexpected pass" (red) until its entry is removed, and any violation that is
 * not in the map fails the test as new drift.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestInfo } from "@playwright/test";
import {
  OVERLAY_RULES,
  PAGE_RULES,
  RULE_TEXT,
  VIEWPORTS,
  type ViewportKey,
} from "./design-rules.ts";
import {
  evaluateRule,
  measureSurface,
  openSurface,
  prepareContext,
  type SurfaceFacts,
} from "./helpers.ts";
import { DEBT_IDS, covers, knownFor } from "./known-issues.ts";
import { surfacesFor, targetEnv } from "./surfaces.ts";

export function defineRuleTests(vpKey: ViewportKey): void {
  const vp = VIEWPORTS[vpKey];
  test.describe("rules @ " + vpKey, () => {
    for (const surface of surfacesFor(process.env.BASE_URL)) {
      test.describe(surface.label, () => {
        let facts: SurfaceFacts | undefined;
        let openError: string | undefined;

        test.beforeAll(async ({ browser }, testInfo: TestInfo) => {
          testInfo.setTimeout(120_000);
          const context = await browser.newContext({
            baseURL: testInfo.project.use.baseURL,
            locale: testInfo.project.use.locale,
            timezoneId: testInfo.project.use.timezoneId,
            colorScheme: "light",
            reducedMotion: "reduce",
            viewport: { width: vp.width, height: vp.height },
            isMobile: vp.isMobile,
            hasTouch: vp.hasTouch,
            deviceScaleFactor: 1,
          });
          try {
            await prepareContext(context);
            const page = await context.newPage();
            await openSurface(page, surface, vp);
            facts = await measureSurface(page, surface);
            // Debug: VISUAL_FACTS_DIR=dir dumps the raw measurements per surface and viewport.
            if (process.env.VISUAL_FACTS_DIR) {
              mkdirSync(process.env.VISUAL_FACTS_DIR, { recursive: true });
              writeFileSync(
                join(process.env.VISUAL_FACTS_DIR, surface.key + "." + vpKey + ".json"),
                JSON.stringify(facts, null, 1),
              );
            }
          } catch (e) {
            openError = String(e instanceof Error ? e.message : e).split("\n")[0];
          } finally {
            await context.close();
          }
        });

        const rules = (surface.kind === "overlay" ? OVERLAY_RULES : PAGE_RULES).filter((rule) => {
          const skip = surface.skip?.[rule];
          return !(skip && (!skip.viewports || skip.viewports.includes(vpKey)));
        });

        for (const rule of rules) {
          // Playwright requires an object-destructured fixtures parameter.
          // eslint-disable-next-line no-empty-pattern
          test(rule + " · " + surface.key, async ({}, testInfo) => {
            testInfo.annotations.push({ type: "rule", description: RULE_TEXT[rule] });
            if (!facts)
              throw new Error(
                surface.label +
                  " @ " +
                  vpKey +
                  ": the page could not be opened or measured (" +
                  openError +
                  ")",
              );
            const violations = evaluateRule(rule, surface, vp, facts);
            const known = knownFor(
              rule,
              surface.key,
              vpKey,
              targetEnv(testInfo.project.use.baseURL),
            );
            const uncovered = violations.filter((v) => !known.some((k) => covers(k, v)));
            const stale = known.filter((k) => !violations.some((v) => covers(k, v)));
            await testInfo.attach("vt-result", {
              body: JSON.stringify({
                rule,
                surface: surface.key,
                label: surface.label,
                viewport: vpKey,
                violations,
                known: known.map((k) => k.id),
                uncovered,
                stale: stale.map((k) => k.id),
              }),
              contentType: "application/json",
            });
            if (uncovered.length) {
              throw new Error(
                "New design-rule drift (" +
                  RULE_TEXT[rule] +
                  "):\n- " +
                  uncovered.map((v) => v.message).join("\n- "),
              );
            }
            if (known.length) {
              for (const k of known)
                testInfo.annotations.push({
                  type: "known-issue",
                  description: k.id + ": " + k.todo,
                });
              test.fail(
                true,
                "Known issue " + known.map((k) => k.id).join(", ") + " (known-issues.ts)",
              );
              // A known entry that no longer reproduces lets the test pass, which test.fail turns red:
              // the issue is fixed, so delete its entry from known-issues.ts.
              const env = targetEnv(testInfo.project.use.baseURL);
              if (stale.some((k) => !(env === "local" && DEBT_IDS.has(k.id)))) return;
              throw new Error(
                "Known issue(s) " +
                  known.map((k) => k.id).join(", ") +
                  " still present:\n- " +
                  violations.map((v) => v.message).join("\n- "),
              );
            }
          });
        }
      });
    }
  });
}
