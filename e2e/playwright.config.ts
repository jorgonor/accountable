import { defineConfig, devices } from '@playwright/test';
import { FRONTEND_PORT } from './helpers/app';

// Chrome is the documented browser prerequisite, but this environment (Alpine
// Linux, musl) cannot run Google Chrome, so Playwright launches its bundled
// Chromium here — Chromium is Chrome-compatible for these e2e suites. Nothing
// else needs to be running, and the user's data file is never touched.
//
// The whole suite shares one app instance and one test database, so tests run
// one at a time, in order.
export default defineConfig({
    testDir: './tests',
    fullyParallel: false,
    workers: 1,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${FRONTEND_PORT}`,
        // Desktop viewport, per the MVP's target (laptop/desktop).
        viewport: devices['Desktop Chrome'].viewport,
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
});
