/**
 * Playwright coverage for the stay-on-look Back rule (#94).
 *
 *   npm run test:e2e:back
 */
import { defineConfig } from "@playwright/test";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8080";

export default defineConfig({
  testDir: "./e2e/back",
  timeout: 90_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    colorScheme: "light",
    locale: "en-GB",
    trace: "retain-on-failure",
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://127.0.0.1:8080",
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
