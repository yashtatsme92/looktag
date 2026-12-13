# Looktag visual suite (draft, not in the repo)

Catches spacing and design-rule drift automatically. Written against origin/main v2.5.90 (live thelooktag.com, 13 Dec 2026).
Nothing here has been committed, branched, pushed or posted. It is a folder of files to add to the repo.

## What the repo already has for testing

- Unit tests: `npm test` (node --test, ~130 files in src/lib, packages/shared, scripts) plus `npm run test:integration`.
- Browser E2E: 30 plain Node scripts in `tests/e2e/*.mjs` using the `playwright` package directly (no @playwright/test runner, no config, no snapshots). Run by `.github/workflows/test.yml` job e2e-guest against `npm run dev` on :8080.
- CI: `test.yml` (unit, e2e-guest, native, prod-server, optional neon-smoke), `neon-preview-branch.yml`, `version-bump.yml`.
- App runs locally with `npm run dev` (vite, port 8080, ephemeral PGlite + seed). The e2e-guest job uses dummy secrets only (see config).
- npm (package-lock.json), Node 22, Prettier (semi, double quotes, width 100). `scripts/browser-guard.mjs` restricts scripts to loopback hosts; this suite keeps that rule (external hosts need `VISUAL_ALLOW_EXTERNAL_HOST=1`).
- Gap: no visual regression tests, no design-rule assertions, no @playwright/test.

## What it checks

Two Playwright projects (same config, `playwright.visual.config.ts`), four widths: 390x844, 834x1194, 1194x834, 1440x900.

**rules** (deterministic, getBoundingClientRect / getComputedStyle, ±1px). One test per width x surface x rule.
Surfaces: Home, Echo lane, Look detail, Creator, Creator not found, Create (empty), You (guest), Privacy, Terms, About, 404, Rank, Houses and House apply (flag-off pages, live only), plus the sign-in sheet, feedback sheet, Privacy choices and shop sheet (pin sheet on tablet/desktop).

| Rule | Asserts |
|---|---|
| gutter | content edge 16 / 24 / 32 phone / tablet / desktop; 80 at 1440 (1344 container); reading pages 680px column (16 / 77 / 257 / 380); /house form column 560; near-miss edges (an element 2-12px off the gutter line) |
| logo-edge | content left edge = header wordmark left edge (tablet and desktop) |
| page-top | first line 12 under the app bar on phone, 32 on tablet and desktop |
| footer-gap | footer links start 24 (phone) / 48 (larger) below the last content (±4) |
| below-footer | nothing below the footer: no container padding, margin or sibling |
| tabbar-clearance | nothing hidden under the phone tab bar |
| grid-gap | look grids 16 / 16 / 24 |
| sheet-padding | sheet and modal inset 16 phone, 24 larger |
| overlay-radius | sheets, modals and popovers radius 12 (top corners only for bottom-docked sheets) |
| control-size | every button / control at least 44px tall |
| control-radius | boxed controls radius 12; circles only on `.tag-pin` |
| title-ellipsis | no `text-overflow: ellipsis` or line-clamp on headings or title-classed elements |
| colour | only #111, #F4F4F4, white (any opacity) and the documented allowlist |
| spacing-scale | margin, padding and gap only from 0/4/8/12/16/24/32/48 plus a documented allowlist (1, 2, 64, 96) |

title-gap (title to first content 16) is implemented but off in `PAGE_RULES`: a name with its handle under it is one title group and needs a selector first.
Every number lives in `e2e/visual/design-rules.ts`. Skips per surface (with a reason) live in `surfaces.ts`.

**screenshots**: `toHaveScreenshot` for every surface at every width (top; page surfaces also at the bottom). 64 tests, 112 images locally, 72 tests / 128 images on live.
Stability: animations and transitions off, reduced motion, `document.fonts.ready`, photos hidden with CSS (boxes kept, pixels dropped, because photos are AI-generated placeholders and change), analytics blocked, fixed clock (`page.clock.setFixedTime`), Europe/Berlin, no retries, `maxDiffPixelRatio` 0.01. On live, feed text that changes with new posts is masked.

## Known issues (so it is green today and red on new drift)

`e2e/visual/known-issues.ts` maps each known violation to an audit ID: V01-V19 (spacing audit), R01 (overlay radius 24), K01-K06 (controls under 44 / wrong radius), T01 (title ellipsis in the phone top bar), C01 (off-palette greys, per surface), S01 (off-scale values, per surface), L01 (local build only). Profile-pass IDs (PV04, PV08, PV09-11, PV14-16, PV36, PV38 ...) are cross-referenced in the todo text of the guest-reachable entries. Each entry has rule + surface/width + measured values + element + a TODO with file:line.

- Entry reproduces: test is `test.fail()`, suite stays green.
- Violation no entry covers: test fails as **new drift**.
- Entry stops reproducing (fix landed): the test "unexpectedly passes" and goes red; the summary lists "Fixed: retire these entries". Delete or narrow the entry.

### Retire a known issue
1. Fix lands. Run `npm run test:visual:rules`.
2. Summary says "Fixed: V0x no longer reproduces on ...". Delete those entries (or narrow `at` / `values`) in known-issues.ts.
3. Re-run until green, then update screenshots (below).

### Add a known issue
Only for a real, accepted deviation with a ticket. Add an entry with the audit or issue ID and a TODO. Never to silence new drift.

## Reading the output

- Console and `test-results/visual/visual-summary.md` (also written to the GitHub step summary): totals, new drift in plain words ("Privacy @ phone-390: content starts 36px from the left edge, expected 16"), fixed issues, known issues per ID.
- HTML report: `playwright-report/visual` (`npm run test:visual:report`). Screenshot diffs are in it.
- `VISUAL_FACTS_DIR=dir` dumps raw measurements per surface and width.
- `VISUAL_INJECT_CSS=file.css` injects a stylesheet on every surface, to preview a fix before it ships (proposed-rule.css flips 127 known tests to "fixed").

## Run it

~~~sh
# once
npm install            # adds @playwright/test
npx playwright install chromium

npm run test:visual           # rules + screenshots; starts npm run dev on :8080 with dummy env if nothing is running
npm run test:visual:rules     # rule layer only
npm run test:visual:screens   # screenshots only
npm run test:visual:live      # rule layer against https://thelooktag.com (read-only GETs)
npm run test:visual:report
~~~

Against a running app: `BASE_URL=http://127.0.0.1:8080 npm run test:visual`. Local Chrome instead of the downloaded Chromium: `PW_CHROMIUM_PATH=/opt/google/chrome/chrome`.

## Update screenshot baselines

~~~sh
npm run test:visual:update          # = playwright test --project=screenshots --update-snapshots=all
~~~

Baselines go to `e2e/visual/__screenshots__/linux/screenshots/*.png` and are committed. Review the diff images like a design review.
**Record baselines on the CI runner, not a laptop**: font rasterisation differs per OS, and the baselines in this draft were made on the Linux box. Use the workflow's manual run with `update_baselines: true`, download the `visual-baselines` artifact, commit it. On a PR, a screenshot diff is only valid when the page change is intentional.

## Files to add to the repo

| Path | What |
|---|---|
| `playwright.visual.config.ts` | config, two projects, dummy-env webServer, guard against external hosts |
| `e2e/visual/design-rules.ts` | the single rules file (numbers, selectors, rule text) |
| `e2e/visual/surfaces.ts` | the surfaces list, skips with reasons, live-only flags |
| `e2e/visual/measure.ts` | in-page measurement functions |
| `e2e/visual/helpers.ts` | open a surface, measure, evaluate rules into plain-word violations |
| `e2e/visual/rules.ts` + `rules.{phone-390,tablet-834,desktop-1194,desktop-1440}.spec.ts` | rule tests, one spec per width |
| `e2e/visual/screenshots.spec.ts` | screenshot baselines |
| `e2e/visual/known-issues.ts` | known-issue map (V/R/K/T/C/S/L IDs) |
| `e2e/visual/summary-reporter.ts` | plain-words summary reporter |
| `.github/workflows/visual.yml` | CI workflow |
| `tsconfig.visual.json` (optional) | from `tsconfig.json` here; the repo tsconfig only includes src, server and packages/shared, so e2e/visual is not typechecked by `npm run typecheck` unless added |

Edits to existing files: `package.json.patch` (6 scripts + `@playwright/test` devDependency, then `npm install` to refresh package-lock.json) and `gitignore.patch` (test-results, playwright-report). After the first baseline run, add `e2e/visual/__screenshots__/`.

## Needs a decision

1. **Where the rule layer runs in CI.** Written as: PR and main run rules + screenshots on a local dev server (dummy env, no secrets, same as e2e-guest); a nightly and manual job runs the rule layer against thelooktag.com. The alternative is running against a preview deploy; that needs a preview URL and nothing in this repo produces one for PRs today.
2. **Houses flag.** Live has Houses switched off through an admin setting; a fresh local database has it on (default true in src/lib/settings/model.ts). The suite therefore skips the two flag-off surfaces locally and carries two local-only entries (L01). Better fix: a one-line seed or env to start the test app with Houses off, or a Houses-on surface set.
3. **Pins are 28px circles.** K03 records this. Either exempt `.tag-pin` from the 44px rule in design-rules.ts or give pins a 44px hit area.
4. **Baselines from CI**, not from a laptop (above).
5. **Required check or not.** Recommend: rules required, screenshots informational for the first two weeks.

## Limits

Guest session only. Not covered: signed-in You (Saved, Drafts, Profile), Edit profile, Create after a photo is added, Houses with the flag on, admin. The profile pass IDs for those (PV13-PV38) are not asserted. Create's camera and upload steps can't run headless.
The spacing-scale and colour rules report a lot on live (C01 and S01 are long per-surface lists) because styles.css has 194 of 665 spacing declarations off-scale and several greys outside the palette; that debt is listed, not hidden.
