Draft run output (13 Dec 2026, box, Chrome /opt/google/chrome/chrome, Playwright 1.62.1).
- live-rules-1, live-rules-2, live-rules-3, live-rules-final: rule layer vs https://thelooktag.com. 773 tests, 383 pass, 390 known issues, 0 new, 0 flaky. Each has html-report/, visual-summary.md|json, stdout.txt.
- live-rules-fixed-css: same run with VISUAL_INJECT_CSS=fixtures/proposed-rule.css (proposed fix injected): 127 known tests flip to "unexpected pass" (retire these entries). 9 new failures come from the CSS approximation, which is not a verified fix for the footer gap on Home/Echo and Privacy.
- live-rules-new-drift: simulated regressions (fixtures/new-drift.css): 203 new failures, each in plain words.
- live-shots-1-generate / -2-verify / -3-verify / -4-final: screenshot layer vs live, baselines then 3 re-runs. 72 tests each, all pass, 0 flaky. Baselines: baselines-live/linux/screenshots (128 PNG).
- local-rules-1..3: rule layer vs a local dev build of origin/main v2.5.90 (/workspace/visual-tests-localapp). local-rules-3 is final: 677 tests, 330 pass, 347 known, 0 new. (1 and 2 predate the local-env handling and show its differences.)
- local-shots-1-generate / -2-verify / -3-verify: 64 tests, 112 PNG in baselines-local, 3 green runs, 0 flaky.
- Baselines were recorded on this box, not on a CI runner. Re-record in CI before merging.

## Restore check (13 Dec 2026, after the box lost /workspace/visual-tests around 17:52 UTC)
- The suite, docs and run folders were back on the box when I looked (restored by the platform, not rewritten by me); I verified line counts, grep checks and a clean typecheck (tsc -p tsconfig.visual.json) instead of rewriting them.
- live-rules-restore-check: rule layer vs https://thelooktag.com. 773 tests, 383 pass, 390 known issues, 0 new, 0 flaky. EXIT 0.
- live-shots-restore-check: screenshot layer vs live against run/baselines-live. 72 tests, 72 pass, 0 flaky. EXIT 0.
- run/baseline-sample.jpg (a scratch contact sheet) was removed again.
- Backup tarball: /home/box/backups/looktag-visual-tests-2026-12-13.tgz (suite and docs only, no node_modules, no baselines, no run output).
