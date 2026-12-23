/**
 * Playwright config for the Looktag visual suite (rule assertions + screenshot baselines).
 *
 *   npm run test:visual              # against BASE_URL, default http://127.0.0.1:8080 (starts npm run dev if nothing is listening)
 *   npm run test:visual:rules        # rule layer only
 *   npm run test:visual:update       # re-record screenshot baselines
 *   BASE_URL=https://thelooktag.com VISUAL_ALLOW_EXTERNAL_HOST=1 npm run test:visual:rules
 */
import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8080";
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/;
// Same guard as scripts/browser-guard.mjs: external hosts are opt-in.
if (
  !LOOPBACK.test(BASE_URL) &&
  process.env.VISUAL_ALLOW_EXTERNAL_HOST !== "1" &&
  process.env.BROWSER_ALLOW_EXTERNAL_HOST !== "1"
) {
  throw new Error(
    BASE_URL +
      " is not a loopback host. Set VISUAL_ALLOW_EXTERNAL_HOST=1 to run the visual suite against it.",
  );
}

export default defineConfig({
  testDir: "./e2e/visual",
  outputDir: process.env.VISUAL_RESULTS_DIR || "test-results/visual",
  snapshotPathTemplate:
    (process.env.VISUAL_SNAPSHOT_DIR || "{testDir}/__screenshots__") +
    "/{platform}/{projectName}/{arg}{ext}",
  timeout: 90_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // No retries: a flaky screenshot or measurement should show up, not be retried away.
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: "disabled",
      caret: "hide",
      scale: "css",
    },
  },
  reporter: [
    [process.env.CI ? "github" : "list"],
    [
      "html",
      { outputFolder: process.env.VISUAL_REPORT_DIR || "playwright-report/visual", open: "never" },
    ],
    ["./e2e/visual/summary-reporter.ts"],
  ],
  use: {
    baseURL: BASE_URL,
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    launchOptions: {
      // CI uses the bundled Chromium (npx playwright install chromium). Locally you can point at Chrome.
      executablePath: process.env.PW_CHROMIUM_PATH || undefined,
      args: [
        "--font-render-hinting=none",
        "--disable-skia-runtime-opts",
        "--force-color-profile=srgb",
      ],
    },
  },
  projects: [
    { name: "rules", testMatch: /rules\..+\.spec\.ts$/, use: { trace: "off" } },
    { name: "screenshots", testMatch: /screenshots\.spec\.ts$/ },
  ],
  // Local build with the same dummy env as the e2e-guest CI job (ephemeral PGlite, no real secrets).
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://127.0.0.1:8080",
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: {
          VITE_AUTH_ENABLED: "true",
          ADMIN_EMAIL: "admin@looktag.studio",
          ADMIN_BOOTSTRAP_PASSWORD: randomBytes(32).toString("hex"),
          BETTER_AUTH_URL: "http://127.0.0.1:8080",
          MIGRATE_LOOK_PHOTOS: "1",
          EMAIL_PROVIDER: "console",
          FEEDBACK_CAPTURE: "1",
          FEEDBACK_TO: "feedback@thelooktag.com",
          VITE_POSTHOG_KEY: "phc_ci_consent_not_real",
          LOOKTAG_SEED_CONTENT: "1",
          // Match live: About, Privacy, Terms and Contact in the footer.
          FOOTER_LINKS_ENABLED: "about,privacy,terms,contact",
        },
      },
});
