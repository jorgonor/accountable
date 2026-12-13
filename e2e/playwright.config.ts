import { defineConfig, devices } from '@playwright/test';

// Chrome only, desktop viewport. The e2e suites start the app itself
// (backend + frontend) via webServer, so `npm run test:e2e` needs nothing
// else running. Google Chrome is a documented prerequisite.
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    // Allow overriding the Chromium executable (e.g. system Chromium).
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  // Starts backend + frontend together (the same stack as `npm run dev`).
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    timeout: 180 * 1000,
    reuseExistingServer: !process.env.CI,
  },
});
