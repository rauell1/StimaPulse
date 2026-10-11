import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { hasAuthCredentials, requireAuth } from "./e2e/auth-state";

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

// In remote execution environments the pre-installed Chromium may be at a
// different revision than the one @playwright/test was built against. Point
// directly at the symlink so tests run without a full browser download.
const localChromium = "/opt/pw-browsers/chromium";
const executablePath = process.env.E2E_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync(localChromium) ? localChromium : undefined);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    ...((hasAuthCredentials || requireAuth) ? [{ name: "auth-setup", testMatch: /auth\.setup\.ts/ }] : []),
    {
      name: "chromium",
      testIgnore: /auth\.setup\.ts/,
      dependencies: (hasAuthCredentials || requireAuth) ? ["auth-setup"] : [],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      testIgnore: /auth\.setup\.ts/,
      dependencies: (hasAuthCredentials || requireAuth) ? ["auth-setup"] : [],
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: process.env.CI
      ? "npm run build:ci && npm run start -- --hostname 127.0.0.1"
      : "npm run dev -- --hostname 127.0.0.1",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
