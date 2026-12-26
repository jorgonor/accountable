// Multi-user suites (ticket 4): sign-in through the real screen in test
// auth mode (no Supabase, no secrets — see helpers/app.ts), record
// attribution, top bar global search, and the user menu (theme choices and
// sign out).
//
// This file overrides the auto `signedIn` fixture with a no-op so every test
// starts signed out and signs in through the UI, exactly like a user.

import {
    test as base,
    expect,
    chooseTheme,
    globalSearch,
    openUserMenu,
    signInViaUi,
} from '../helpers/fixtures';

const test = base.extend<{ signedIn: void }>({
    signedIn: async ({}, use) => {
        await use();
    },
});

const ALICE = 'alice.smith@accountable.local';
const BOB = 'bob@accountable.local';

async function signIn(page: import('@playwright/test').Page, email: string) {
    await page.goto('/');
    await signInViaUi(page, email);
}

async function listOrganizations(
    page: import('@playwright/test').Page,
    email: string,
) {
    const response = await page.request.get('/api/organizations', {
        headers: { Authorization: `Bearer ${email}` },
    });
    expect(response.ok()).toBeTruthy();
    return response.json();
}

test.describe('Sign-in screen (test auth)', () => {
    test('signed out, every page shows the sign-in screen', async ({
        page,
    }) => {
        await page.goto('/organizations');
        await expect(
            page.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible();
        await expect(page.getByLabel('Email')).toBeVisible();
        await expect(page.getByLabel('Password')).toBeVisible();
        // The app itself (navigation, dashboard) is not reachable signed out.
        await expect(
            page.getByRole('heading', { name: 'Dashboard' }),
        ).toHaveCount(0);

        await page.goto('/deals');
        await expect(
            page.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible();
    });

    test('sign-in validates email and password', async ({ page }) => {
        await page.goto('/');
        await page
            .getByRole('button', { name: 'Sign in', exact: true })
            .click();
        await expect(page.locator('.form-error')).toContainText(
            'Email is required.',
        );

        await page.getByLabel('Email').fill('not-an-email');
        await page
            .getByRole('button', { name: 'Sign in', exact: true })
            .click();
        await expect(page.locator('.form-error')).toContainText(
            'Enter a valid email address.',
        );

        await page.getByLabel('Email').fill(ALICE);
        await page
            .getByRole('button', { name: 'Sign in', exact: true })
            .click();
        await expect(page.locator('.form-error')).toContainText(
            'Password is required.',
        );
        await expect(
            page.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible();
    });

    test('signing in opens the app and the session survives a reload', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        await expect(
            page.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeVisible();

        await page.reload();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: `User menu for ${ALICE}` }),
        ).toBeVisible();
    });

    test('signing out returns to the sign-in screen and stays there', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        await openUserMenu(page);
        await page.getByRole('menuitem', { name: 'Sign out' }).click();

        await expect(
            page.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible();
        await page.reload();
        await expect(
            page.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible();
    });
});

test.describe('Record attribution', () => {
    test('records created and edited through the UI are attributed to the signed-in user', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        await page.goto('/organizations');
        await page
            .getByRole('button', { name: 'Add organization', exact: true })
            .click();
        await page.fill('#org-name', 'Attribution Co');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Added Attribution Co.',
        );

        const afterCreate = await listOrganizations(page, ALICE);
        const created = afterCreate.find(
            (org: { name: string }) => org.name === 'Attribution Co',
        );
        const seeded = afterCreate.find(
            (org: { name: string }) => org.name === 'Acme Corp',
        );
        expect(typeof created.created_by_id).toBe('number');
        expect(created.updated_by_id).toBe(created.created_by_id);
        // Sample data belongs to the seed user, a different person.
        expect(typeof seeded.created_by_id).toBe('number');
        expect(seeded.created_by_id).not.toBe(created.created_by_id);

        // Bob edits Alice's record: updated_by changes, created_by stays.
        await openUserMenu(page);
        await page.getByRole('menuitem', { name: 'Sign out' }).click();
        await signInViaUi(page, BOB);
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit Attribution Co' }).click();
        await page.fill('#org-name', 'Attribution Co Ltd');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved Attribution Co Ltd.',
        );

        const afterEdit = await listOrganizations(page, BOB);
        const edited = afterEdit.find(
            (org: { name: string }) => org.name === 'Attribution Co Ltd',
        );
        expect(edited.created_by_id).toBe(created.created_by_id);
        expect(typeof edited.updated_by_id).toBe('number');
        expect(edited.updated_by_id).not.toBe(edited.created_by_id);
    });
});

test.describe('Global search', () => {
    test('finds an organization and a deal by part of the name, in any case', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        await globalSearch(page, 'acme');

        const results = page.locator('#global-search-results');
        await expect(results.getByText('Organizations')).toBeVisible();
        await expect(
            results.getByRole('link', { name: 'Acme Corp' }),
        ).toBeVisible();
        await expect(results.getByText('Deals')).toBeVisible();
        await expect(
            results.getByRole('link', { name: 'Acme ERP rollout' }),
        ).toBeVisible();

        // Selecting a result navigates straight to the record.
        await results.getByRole('link', { name: 'Acme Corp' }).click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Acme Corp' }),
        ).toBeVisible();
    });

    test('finds records by upper-case text and contacts by email', async ({
        page,
    }) => {
        await signIn(page, ALICE);

        await globalSearch(page, 'GLOBEX');
        const results = page.locator('#global-search-results');
        await expect(
            results.getByRole('link', { name: 'Globex', exact: true }),
        ).toBeVisible();
        await expect(
            results.getByRole('link', { name: 'Globex line upgrade' }),
        ).toBeVisible();

        await globalSearch(page, 'dana@acme');
        await expect(results.getByText('Contacts')).toBeVisible();
        await expect(
            results.getByRole('link', { name: /Dana Reed/ }),
        ).toBeVisible();
    });

    test('no matches shows a no-results message', async ({ page }) => {
        await signIn(page, ALICE);
        await globalSearch(page, 'zzzqq');
        await expect(page.locator('#global-search-results')).toContainText(
            'No results for',
        );
    });
});

test.describe('User menu and theme', () => {
    test('the menu shows the email and theme choices; Escape closes it', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        const trigger = await openUserMenu(page);

        await expect(page.locator('.user-menu-dropdown')).toContainText(ALICE);
        await expect(trigger).toContainText('AS');
        const light = page.getByRole('menuitemradio', { name: 'Light' });
        await expect(light).toHaveAttribute('aria-checked', 'true');
        await expect(
            page.getByRole('menuitemradio', { name: 'Dark' }),
        ).toHaveAttribute('aria-checked', 'false');
        await expect(
            page.getByRole('menuitem', { name: 'Sign out' }),
        ).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(
            page.getByRole('menu', { name: 'User menu' }),
        ).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('choosing Dark applies it, remembers it, and survives a reload', async ({
        page,
    }) => {
        await signIn(page, ALICE);
        await page.emulateMedia({ colorScheme: 'light' });
        await openUserMenu(page);
        await chooseTheme(page, 'Dark');

        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await expect(
            page.getByRole('menuitemradio', { name: 'Dark' }),
        ).toHaveAttribute('aria-checked', 'true');
        const stored = await page.evaluate(() =>
            localStorage.getItem('accountable-theme'),
        );
        expect(stored).toBe('dark');

        await page.reload();
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
    });

    test('System follows the device setting', async ({ page }) => {
        await signIn(page, ALICE);
        await page.emulateMedia({ colorScheme: 'dark' });
        await openUserMenu(page);
        await chooseTheme(page, 'System');

        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        const stored = await page.evaluate(() =>
            localStorage.getItem('accountable-theme'),
        );
        expect(stored).toBe('system');

        await page.emulateMedia({ colorScheme: 'light' });
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'light',
        );

        // The menu is still open from choosing System; close it first.
        await page.keyboard.press('Escape');
        await openUserMenu(page);
        await chooseTheme(page, 'Light');
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'light',
        );
    });
});
