#!/bin/sh
# Usage: run-phase.sh <name> <target live|local> <project rules|screenshots|all> [extra playwright args]
# Box-only driver for the draft runs; everything lands in run/<name>/.
cd /workspace/visual-tests
NAME=$1; TARGET=$2; PROJ=$3; shift 3
export PW_CHROMIUM_PATH=/opt/google/chrome/chrome
if [ "$TARGET" = live ]; then export BASE_URL=https://thelooktag.com VISUAL_ALLOW_EXTERNAL_HOST=1; else export BASE_URL=http://127.0.0.1:8095; fi
export VISUAL_RESULTS_DIR=/tmp/vt-results-$NAME VISUAL_REPORT_DIR=run/$NAME/html-report VISUAL_SUMMARY_DIR=run/$NAME
export VISUAL_SNAPSHOT_DIR=/workspace/visual-tests/run/baselines-$TARGET
mkdir -p run/$NAME
P=""; [ "$PROJ" != all ] && P="--project=$PROJ"
start=$(date +%s)
PLAYWRIGHT_HTML_REPORT=run/$NAME/html-report npx playwright test -c playwright.visual.config.ts $P --reporter=list,html,./e2e/visual/summary-reporter.ts "$@" > run/$NAME/stdout.txt 2>&1
code=$?
echo "EXIT $code in $(( $(date +%s) - start ))s" >> run/$NAME/stdout.txt
echo "EXIT $code" > run/$NAME/done
