import { defineConfig, devices } from "@playwright/test";

// Set CHROME_PATH to use an installed Chrome when Playwright's own browser
// can't be downloaded (e.g. CI behind a proxy).
const executablePath = process.env.CHROME_PATH || undefined;
const port = Number(process.env.PORT || 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    launchOptions: { executablePath },
  },
  projects: [
    // Spec targets phones first: trace with a finger on a small screen.
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions: { executablePath } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } },
  ],
  webServer: [
    {
      // Stub Supabase API so signed-in specs run without a project.
      command: "node tests/e2e/support/fake-supabase.mjs",
      url: "http://127.0.0.1:54321/health",
      reuseExistingServer: !process.env.CI,
    },
    {
      // CI tests what ships. The dev server compiles pages while tests run, and can reload the one under test.
      command: process.env.CI ? `npx next build && npx next start -p ${port}` : `npx next dev --webpack -p ${port}`,
      url: `http://localhost:${port}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "test-anon-key",
      },
    },
  ],
});
