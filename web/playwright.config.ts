import { defineConfig } from "@playwright/test";
import path from "node:path";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const authState = (role: "member" | "supervisor" | "admin") =>
  path.join(process.cwd(), "playwright", ".auth", `${role}.json`);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["line"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://sd_user:sd_password@127.0.0.1:5432/sd_projects",
      AUTH_SECRET:
        process.env.AUTH_SECRET ??
        "playwright-only-secret-change-before-production-1234",
      APP_TIMEZONE: process.env.APP_TIMEZONE ?? "Asia/Shanghai",
    },
  },
  projects: [
    {
      name: "auth-setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "member-chromium",
      testMatch: /(?:member-projects|completion)\.spec\.ts/,
      dependencies: ["auth-setup"],
      use: {
        browserName: "chromium",
        storageState: authState("member"),
      },
    },
    {
      name: "supervisor-chromium",
      testMatch: /supervisor-projects\.spec\.ts/,
      dependencies: ["auth-setup"],
      use: {
        browserName: "chromium",
        storageState: authState("supervisor"),
      },
    },
    {
      name: "admin-chromium",
      testMatch: /admin-access\.spec\.ts/,
      dependencies: ["auth-setup"],
      use: {
        browserName: "chromium",
        storageState: authState("admin"),
      },
    },
  ],
});
