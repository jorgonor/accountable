// Shared Playwright fixtures for the e2e suites.
//
// - app: the app itself (backend + frontend) is started once per worker,
//   against the e2e test database on the e2e ports, and stopped (with the
//   database removed) when the worker finishes. Tests need nothing else
//   running.
// - sampleData: every test starts from the fixed sample data, via the
//   documented `npm run seed` command pointed at the test database.
// - consoleErrors: success criterion 8 — no errors in the browser console
//   throughout. Any console error or uncaught page error fails the test.

import { test as base, expect } from '@playwright/test';
import { ensureApp, resetToSampleData, stopApp } from './app';

export const test = base.extend<{ consoleErrors: string[] }>({
    app: [
        async ({}, use) => {
            await ensureApp();
            await use();
            await stopApp();
        },
        { scope: 'worker', auto: true },
    ],

    sampleData: [
        async ({}, use) => {
            await resetToSampleData();
            await use();
        },
        { auto: true },
    ],

    consoleErrors: async ({ page }, use, testInfo) => {
        const errors: string[] = [];
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) =>
            errors.push(`Uncaught page error: ${error.message}`),
        );
        await use(errors);
        expect(
            errors,
            `Browser console errors during "${testInfo.title}"`,
        ).toEqual([]);
    },
});

export { expect };
