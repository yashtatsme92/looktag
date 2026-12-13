## Summary
Add the Looktag visual regression suite (design rules plus screenshots) and wire it into CI. Design-owned draft by Principal design; the files exist and you are adding them to the repo. Do not change app code or styles. Fixing the known issues is separate work.

Source of truth for every file: branch `design/visual-tests`, folder `.superdesign/visual-tests/` (README.md explains each one; `run/` has the draft run output). Copy from there into the repo root paths below, then delete `.superdesign/visual-tests/` from your PR.

## Goal

Spacing and design-rule drift fails CI automatically. Today the known-issues map has 92 entries across 29 IDs (718 violations on live): spacing audit V01-V19 plus radius, control and palette items. They are mapped in a known-issues file, so the suite is green now and goes red on any new drift or when a known issue is fixed and its entry is not removed.

## Add these files (copy verbatim, keep paths)

~~~
playwright.visual.config.ts
e2e/visual/design-rules.ts
e2e/visual/surfaces.ts
e2e/visual/measure.ts
e2e/visual/helpers.ts
e2e/visual/known-issues.ts
e2e/visual/rules.ts
e2e/visual/rules.phone-390.spec.ts
e2e/visual/rules.tablet-834.spec.ts
e2e/visual/rules.desktop-1194.spec.ts
e2e/visual/rules.desktop-1440.spec.ts
e2e/visual/screenshots.spec.ts
e2e/visual/summary-reporter.ts
.github/workflows/visual.yml
tsconfig.visual.json        (optional, typechecks e2e/visual: npx tsc -p tsconfig.visual.json)
~~~

## Edit these files

1. `package.json`: apply `package.json.patch`: add devDependency `@playwright/test` ^1.62.0 (same major as the existing `playwright` ^1.62.0) and the scripts `test:visual`, `test:visual:rules`, `test:visual:screens`, `test:visual:update`, `test:visual:live`, `test:visual:report`. Run `npm install` and commit the updated `package-lock.json`. Keep npm; Node 22.
2. `.gitignore`: apply `gitignore.patch` (`test-results`, `playwright-report`).
3. `CONTRIBUTING.md`: add a "Visual tests" section pointing at the README text (run, update baselines, retire known issues).

Do not touch `tests/e2e/*.mjs`, `test.yml` or the `npm test` script. This suite is separate on purpose (@playwright/test runner, own config).

## CI wiring

`.github/workflows/visual.yml` (already written):
- `visual-local`: on pull_request and push to main. `npm ci`, `npx playwright install --with-deps chromium`, `npm run test:visual`. The config starts `npm run dev` on 127.0.0.1:8080 with dummy env (VITE_AUTH_ENABLED, EMAIL_PROVIDER=console, FEEDBACK_CAPTURE, VITE_POSTHOG_KEY dummy, FOOTER_LINKS_ENABLED=about,privacy,terms,contact, random admin password). No secrets. Uploads `playwright-report/visual` and `test-results/visual`; appends the plain-words summary to the step summary.
- `visual-live`: nightly cron and manual `target=live`. Rule layer only against https://thelooktag.com with `VISUAL_ALLOW_EXTERNAL_HOST=1`. Read-only page loads.
- Manual run with `update_baselines: true` re-records screenshots on the runner and uploads them as the `visual-baselines` artifact.

First baselines must come from CI, not the box: run the workflow manually with `update_baselines`, download the artifact into `e2e/visual/__screenshots__/` (path: `linux/screenshots/*.png`), commit, then confirm two consecutive normal runs are green.

## Acceptance criteria

1. `npm install && npx playwright install chromium && npm run test:visual:rules` is green on main with 0 new failures. Draft numbers on local build: 677 rule tests, 330 pass, 347 expected failures (known issues), 0 failures. On live: 773 tests, 383 pass, 390 expected failures, 29 audit IDs, 718 violations.
2. `npm run test:visual:screens` after `npm run test:visual:update` is green twice in a row (draft: 64 tests / 112 images, 3 consecutive green runs, 0 flaky).
3. New drift is red and says what is wrong in words. Verify by adding `padding-left: 20px` to `.native-main` temporarily: rules fail with "content starts 20px from the left edge, expected 24" (draft check with `VISUAL_INJECT_CSS`: 203 new failures).
4. Fixing a known issue turns its test red as an unexpected pass and the summary names the entry. Verify with `VISUAL_INJECT_CSS=run/fixtures/proposed-rule.css` (draft: 127 unexpected passes).
5. All numbers come from `e2e/visual/design-rules.ts`; no literal rule values in the specs.
6. No retries, no `test.skip` added to hide failures, `forbidOnly` in CI.
7. `npx tsc -p tsconfig.visual.json` has no errors. `npm run lint` and Prettier pass on the new files (lines may need reflowing to width 100; do not change behaviour).
8. `npm test`, `npm run typecheck` and the existing e2e-guest job are unchanged and green.
9. The run takes under 15 minutes in CI (draft: ~1.5 min per project locally with 4 workers; CI uses 2).
10. Scheduled live job fails only on new drift, never on the known-issues map.

## Pending decisions (Yash has not decided; do not guess, do not merge until resolved)

- **PENDING:** Rule layer in CI against the local dev build (as written) or a preview deploy.
- **PENDING:** Pins (28px circles): exempt from the 44px rule, or keep circles with a 44px hit area (known issue K03). Design recommends the 44px hit area.
- **PENDING:** Required checks: rules required and screenshots informational for two weeks (design's recommendation), or both required.
- **PENDING:** Houses defaults to on in a fresh database but is off on live (admin setting). Preferred: let the test app start with Houses off, then delete the L01 entries and the `liveOnly` flags in surfaces.ts.

## Out of scope

Fixing any known issue; changing styles; signed-in screens; Create after a photo is added; Houses with the flag on. Do not file engineering issues from the known-issues map: the owner decides what is fixed and when.
