// Shared Playwright fixtures for the e2e suites.
//
// - app: the app itself (backend + frontend) is started once per worker,
//   against the e2e test database on the e2e ports, and stopped (with the
//   database removed) when the worker finishes. Tests need nothing else
//   running.
// - sampleData: every test starts from the fixed sample data, via the
//   documented `npm run seed` command pointed at the test database.
// - signedIn: the app shows the sign-in screen while signed out, so every
//   test seeds a test-auth session (frontend/src/lib/auth.ts stores it in
//   localStorage; the backend's test auth identifies the user from the Bearer
//   token — see helpers/app.ts, which keeps Supabase settings out of the e2e
//   environment entirely, so no CI secrets are needed). Suites that exercise
//   the real sign-in flow override this fixture with a no-op and sign in
//   through the UI with `signInViaUi` (see 07-auth-search-menu.spec.ts).
// - consoleErrors: success criterion 8 — no errors in the browser console
//   throughout. Any console error or uncaught page error fails the test.

import { test as base, expect, type Page } from '@playwright/test';
import { ensureApp, resetToSampleData, stopApp } from './app';

// The user the auto-seeded session signs in as, and the localStorage key
// frontend/src/lib/auth.ts keeps the session under (token = email in test
// auth mode).
export const TEST_USER_EMAIL = 'e2e@accountable.local';
export const SESSION_STORAGE_KEY = 'accountable-session';

// Seeds a test-auth session for `email` before the app loads, so the test
// lands on the app without going through the sign-in screen. The backend's
// test auth takes the user from the Bearer token, so records created here
// are attributed to this user.
export async function seedSession(page: Page, email: string): Promise<void> {
    await page.addInitScript(
        ({ key, value }) => {
            try {
                localStorage.setItem(key, value);
            } catch {
                // Storage blocked: the app shows the sign-in screen.
            }
        },
        {
            key: SESSION_STORAGE_KEY,
            value: JSON.stringify({ token: email, email }),
        },
    );
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Signs in through the real sign-in screen (test auth: any password works,
// matching backend/auth.py). Call it while on the sign-in screen; it lands
// on the dashboard with the user menu showing for `email`.
export async function signInViaUi(
    page: Page,
    email: string,
    password = 'anything',
): Promise<void> {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
        page.getByRole('button', {
            name: new RegExp(`User menu for ${escapeRegExp(email)}`),
        }),
    ).toBeVisible();
}

// Opens the user menu (the initials button in the top bar) and returns its
// trigger button.
export async function openUserMenu(page: Page) {
    const trigger = page.getByRole('button', { name: /User menu/ });
    await trigger.click();
    await expect(page.getByRole('menu', { name: 'User menu' })).toBeVisible();
    return trigger;
}

// Chooses a theme (Light / Dark / System) from the open user menu.
export async function chooseTheme(
    page: Page,
    label: 'Light' | 'Dark' | 'System',
): Promise<void> {
    await page.getByRole('menuitemradio', { name: label }).click();
}

// Types into the top bar global search and returns its input.
export async function globalSearch(page: Page, query: string) {
    const input = page.getByPlaceholder('Find organizations, contacts, deals');
    await input.fill(query);
    return input;
}

export const test = base.extend<{
    consoleErrors: string[];
    signedIn: void;
}>({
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

    signedIn: [
        async ({ page }, use) => {
            await seedSession(page, TEST_USER_EMAIL);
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
