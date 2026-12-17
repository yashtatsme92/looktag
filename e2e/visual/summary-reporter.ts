/**
 * Plain-words summary of the visual run. Prints:
 *  - new drift (fails the build), with every violation spelled out
 *  - fixed known issues (unexpected passes): entries to delete from known-issues.ts
 *  - known issues still present, counted per audit ID
 *  - screenshot diffs
 * and writes the same text to <outputDir>/visual-summary.md plus visual-summary.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";

interface VtResult {
  rule: string;
  surface: string;
  label: string;
  viewport: string;
  violations: { message: string }[];
  known: string[];
  uncovered: { message: string }[];
  stale: string[];
}

export default class SummaryReporter implements Reporter {
  private outDir = "test-results/visual";
  private newDrift: string[] = [];
  private fixed: string[] = [];
  private knownCounts = new Map<string, number>();
  private knownViolations = 0;
  private all: unknown[] = [];
  private shotFailures: string[] = [];
  private errors: string[] = [];
  private counts = {
    total: 0,
    passed: 0,
    knownFail: 0,
    failed: 0,
    unexpectedPass: 0,
    skipped: 0,
    flaky: 0,
  };

  onBegin(config: FullConfig, _suite: Suite): void {
    this.outDir = process.env.VISUAL_SUMMARY_DIR || config.projects[0]?.outputDir || this.outDir;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.retry < test.retries && result.status !== "passed" && result.status !== "skipped")
      return;
    this.counts.total++;
    const outcome = test.outcome();
    const att = result.attachments.find((a) => a.name === "vt-result" && a.body);
    const vt: VtResult | null =
      att && att.body ? (JSON.parse(att.body.toString("utf8")) as VtResult) : null;
    if (vt) for (const v of vt.violations) this.all.push({ ...(v as object), known: vt.known });
    if (outcome === "skipped") {
      this.counts.skipped++;
      return;
    }
    if (outcome === "flaky") this.counts.flaky++;
    const expectedFail = test.expectedStatus === "failed";
    if (expectedFail && result.status === "failed") {
      this.counts.knownFail++;
      if (vt) {
        for (const id of vt.known) this.knownCounts.set(id, (this.knownCounts.get(id) || 0) + 1);
        this.knownViolations += vt.violations.length;
      }
      return;
    }
    if (expectedFail && result.status === "passed") {
      this.counts.unexpectedPass++;
      if (vt)
        this.fixed.push(
          vt.stale.join(", ") +
            " no longer reproduces on " +
            vt.label +
            " @ " +
            vt.viewport +
            " (" +
            vt.rule +
            "). Delete or narrow that entry in e2e/visual/known-issues.ts.",
        );
      else this.fixed.push(test.title + ": passed but was marked as a known failure.");
      return;
    }
    if (result.status === "passed") {
      this.counts.passed++;
      return;
    }
    this.counts.failed++;
    if (vt && vt.uncovered.length)
      for (const v of vt.uncovered) this.newDrift.push("[" + vt.rule + "] " + v.message);
    else if (test.parent.project()?.name === "screenshots")
      this.shotFailures.push(test.titlePath().slice(2).join(" › ") + ": " + firstLine(result));
    else this.errors.push(test.titlePath().slice(2).join(" › ") + ": " + firstLine(result));
  }

  onEnd(result: FullResult): void {
    const c = this.counts;
    const lines: string[] = [];
    lines.push("# Looktag visual suite: " + (result.status === "passed" ? "PASSED" : "FAILED"));
    lines.push("");
    lines.push(
      "Tests: " +
        c.total +
        " | passed " +
        c.passed +
        " | known issues (expected failures) " +
        c.knownFail +
        " | new failures " +
        c.failed +
        " | fixed known issues (unexpected passes) " +
        c.unexpectedPass +
        " | flaky " +
        c.flaky +
        " | skipped " +
        c.skipped,
    );
    lines.push("");
    if (this.newDrift.length) {
      lines.push(
        "## New drift: these break a design rule and are not in the known-issues map (" +
          this.newDrift.length +
          ")",
      );
      for (const l of this.newDrift) lines.push("- " + l);
      lines.push("");
    }
    if (this.fixed.length) {
      lines.push("## Fixed: retire these known-issue entries (" + this.fixed.length + ")");
      for (const l of this.fixed) lines.push("- " + l);
      lines.push("");
    }
    if (this.shotFailures.length) {
      lines.push(
        "## Screenshots that changed (" +
          this.shotFailures.length +
          "): check the HTML report diff, then fix or run npm run test:visual:update",
      );
      for (const l of this.shotFailures) lines.push("- " + l);
      lines.push("");
    }
    if (this.errors.length) {
      lines.push("## Errors (" + this.errors.length + ")");
      for (const l of this.errors) lines.push("- " + l);
      lines.push("");
    }
    if (this.knownCounts.size) {
      lines.push(
        "## Known issues still present: " +
          this.knownCounts.size +
          " IDs across " +
          c.knownFail +
          " tests (" +
          this.knownViolations +
          " individual violations)",
      );
      for (const [id, n] of [...this.knownCounts].sort((a, b) =>
        a[0].localeCompare(b[0], "en", { numeric: true }),
      ))
        lines.push("- " + id + ": " + n + " test(s)");
      lines.push("");
    }
    const text = lines.join("\n");
    console.log("\n" + text);
    try {
      mkdirSync(this.outDir, { recursive: true });
      writeFileSync(join(this.outDir, "visual-summary.md"), text + "\n");
      writeFileSync(
        join(this.outDir, "visual-summary.json"),
        JSON.stringify(
          {
            status: result.status,
            counts: c,
            newDrift: this.newDrift,
            fixed: this.fixed,
            screenshots: this.shotFailures,
            errors: this.errors,
            known: Object.fromEntries(this.knownCounts),
            violations: this.all,
          },
          null,
          1,
        ),
      );
    } catch {
      /* summary file is best effort */
    }
  }

  printsToStdio(): boolean {
    return true;
  }
}

function firstLine(r: TestResult): string {
  const m = r.error?.message || r.errors[0]?.message || r.status;
  return (
    m
      // Strip ANSI escape sequences from the console error.
      // eslint-disable-next-line no-control-regex
      .replace(/\u001b\[[0-9;]*m/g, "")
      .split("\n")
      .filter(Boolean)
      .slice(0, 2)
      .join(" ")
      .slice(0, 300)
  );
}
