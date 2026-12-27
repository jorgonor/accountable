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

    test('attribution is displayed in tables, detail pages, timelines, and dashboard, and nowhere else', async ({
        page,
    }) => {
        // Alice creates an organization, contact, deal, and activities (one with a follow-up).
        await signIn(page, ALICE);

        await page.goto('/organizations');
        await page
            .getByRole('button', { name: 'Add organization', exact: true })
            .click();
        await page.fill('#org-name', 'Northwind Co');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Added Northwind Co.',
        );

        await page.goto('/contacts');
        await page
            .getByRole('button', { name: 'Add contact', exact: true })
            .click();
        await page.fill('#contact-name', 'Pat Quinn');
        await page.selectOption('#contact-organization', {
            label: 'Northwind Co',
        });
        await page.getByRole('button', { name: 'Save contact' }).click();
        await expect(page.locator('.toast')).toContainText('Added Pat Quinn.');

        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Add deal', exact: true })
            .click();
        await page.fill('#deal-name', 'Northwind Renewal');
        await page.selectOption('#deal-organization', {
            label: 'Northwind Co',
        });
        await page.selectOption('#deal-contact', { label: 'Pat Quinn' });
        await page.fill('#deal-value', '5000');
        await page.getByRole('button', { name: 'Save deal' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Added Northwind Renewal.',
        );

        // On Pat Quinn's detail page, Alice logs two activities: one stays Alice-only,
        // one will be edited by Bob (with a future follow-up date so it appears on Dashboard).
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Pat Quinn' }).click();
        await page
            .getByRole('button', { name: 'Log activity', exact: true })
            .click();
        await page.fill('#activity-description', 'Alice intro call');
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText('Activity logged.');

        await page
            .getByRole('button', { name: 'Log activity', exact: true })
            .click();
        await page.fill('#activity-description', 'Follow up with Pat');
        await page.fill('#activity-follow-up', '2099-05-01');
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText('Activity logged.');

        // On Northwind Renewal's deal page, Alice logs two activities as well.
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Northwind Renewal' }).click();
        await page
            .getByRole('button', { name: 'Log activity', exact: true })
            .click();
        await page.fill('#activity-description', 'Alice deal note');
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText('Activity logged.');

        await page
            .getByRole('button', { name: 'Log activity', exact: true })
            .click();
        await page.fill('#activity-description', 'Send renewal quote');
        await page.fill('#activity-follow-up', '2099-06-01');
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText('Activity logged.');

        // Bob signs in and edits the organization, contact, deal, and one activity each.
        await openUserMenu(page);
        await page.getByRole('menuitem', { name: 'Sign out' }).click();
        await signInViaUi(page, BOB);

        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit Northwind Co' }).click();
        await page.fill('#org-industry', 'Logistics');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved Northwind Co.',
        );

        await page.goto('/contacts');
        await page.getByRole('button', { name: 'Edit Pat Quinn' }).click();
        await page.fill('#contact-job-title', 'VP Ops');
        await page.getByRole('button', { name: 'Save contact' }).click();
        await expect(page.locator('.toast')).toContainText('Saved Pat Quinn.');

        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Edit Northwind Renewal' })
            .click();
        await page.fill('#deal-value', '6000');
        await page.getByRole('button', { name: 'Save deal' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved Northwind Renewal.',
        );

        // Bob edits one contact activity (leaving it not done so it stays in Follow-ups).
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Pat Quinn' }).click();
        const contactFollowUpItem = page.locator('.timeline-item', {
            hasText: 'Follow up with Pat',
        });
        await contactFollowUpItem.getByRole('button', { name: 'Edit' }).click();
        await page.fill(
            '#activity-description',
            'Follow up with Pat (updated)',
        );
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved the activity.',
        );

        // Bob edits one deal activity (leaving it not done).
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Northwind Renewal' }).click();
        const dealFollowUpItem = page.locator('.timeline-item', {
            hasText: 'Send renewal quote',
        });
        await dealFollowUpItem.getByRole('button', { name: 'Edit' }).click();
        await page.fill(
            '#activity-description',
            'Send renewal quote (updated)',
        );
        await page.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved the activity.',
        );

        // 1. Tables show creator email (Alice) only, never updater email (Bob).
        await page.goto('/organizations');
        const orgRow = page.locator('tbody tr', { hasText: 'Northwind Co' });
        await expect(orgRow).toContainText(ALICE);
        await expect(orgRow).not.toContainText(BOB);

        await page.goto('/contacts');
        const contactRow = page.locator('tbody tr', { hasText: 'Pat Quinn' });
        await expect(contactRow).toContainText(ALICE);
        await expect(contactRow).not.toContainText(BOB);

        await page.goto('/deals');
        const dealRow = page.locator('tbody tr', {
            hasText: 'Northwind Renewal',
        });
        await expect(dealRow).toContainText(ALICE);
        await expect(dealRow).not.toContainText(BOB);

        // 2. Organization detail page: shows both creator and updater for the org,
        // and creator-only in the Contacts + Deals sub-tables.
        await page.goto('/organizations');
        await page.getByRole('link', { name: 'Northwind Co' }).click();
        const orgDetails = page.getByLabel('Organization details');
        await expect(orgDetails).toContainText(`Created by${ALICE}`);
        await expect(orgDetails).toContainText(`Last updated by${BOB}`);

        const orgContactRow = page.locator(
            'section[aria-labelledby="org-contacts-heading"] tbody tr',
            { hasText: 'Pat Quinn' },
        );
        await expect(orgContactRow).toContainText(ALICE);
        await expect(orgContactRow).not.toContainText(BOB);

        const orgDealRow = page.locator(
            'section[aria-labelledby="org-deals-heading"] tbody tr',
            { hasText: 'Northwind Renewal' },
        );
        await expect(orgDealRow).toContainText(ALICE);
        await expect(orgDealRow).not.toContainText(BOB);

        // 3. Contact detail page + timeline: both emails for contact; activity collapse rule.
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Pat Quinn' }).click();
        const contactDetails = page.getByLabel('Contact details');
        await expect(contactDetails).toContainText(`Created by${ALICE}`);
        await expect(contactDetails).toContainText(`Last updated by${BOB}`);

        const aliceContactActivity = page.locator('.timeline-item', {
            hasText: 'Alice intro call',
        });
        await expect(aliceContactActivity).toContainText(`Created by ${ALICE}`);
        await expect(aliceContactActivity).not.toContainText('and updated by');

        const bobEditedContactActivity = page.locator('.timeline-item', {
            hasText: 'Follow up with Pat (updated)',
        });
        await expect(bobEditedContactActivity).toContainText(
            `Created by ${ALICE} and updated by ${BOB}`,
        );

        // 4. Deal detail page + timeline: both emails for deal; activity collapse rule.
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Northwind Renewal' }).click();
        const dealDetails = page.getByLabel('Deal details');
        await expect(dealDetails).toContainText(`Created by${ALICE}`);
        await expect(dealDetails).toContainText(`Last updated by${BOB}`);

        const aliceDealActivity = page.locator('.timeline-item', {
            hasText: 'Alice deal note',
        });
        await expect(aliceDealActivity).toContainText(`Created by ${ALICE}`);
        await expect(aliceDealActivity).not.toContainText('and updated by');

        const bobEditedDealActivity = page.locator('.timeline-item', {
            hasText: 'Send renewal quote (updated)',
        });
        await expect(bobEditedDealActivity).toContainText(
            `Created by ${ALICE} and updated by ${BOB}`,
        );

        // 5. Dashboard Recent activity and Follow-ups show the same activity wording.
        await page.goto('/');
        const recentSection = page.locator('.list-card', {
            hasText: 'Recent activity',
        });
        const recentAlice = recentSection.locator('.activity-item', {
            hasText: 'Alice deal note',
        });
        await expect(recentAlice).toContainText(`Created by ${ALICE}`);
        await expect(recentAlice).not.toContainText('and updated by');

        const recentEdited = recentSection.locator('.activity-item', {
            hasText: 'Send renewal quote (updated)',
        });
        await expect(recentEdited).toContainText(
            `Created by ${ALICE} and updated by ${BOB}`,
        );

        const followUpEdited = page.locator('.followup-item', {
            hasText: 'Send renewal quote (updated)',
        });
        await expect(followUpEdited).toContainText(
            `Created by ${ALICE} and updated by ${BOB}`,
        );

        // 6. Pipeline page and open create/edit forms show no attribution text.
        await page.goto('/pipeline');
        await expect(
            page.getByRole('heading', { level: 1, name: 'Pipeline' }).first(),
        ).toBeVisible();
        await expect(page.locator('.pipeline-board')).toBeVisible();
        await expect(page.locator('.page').first()).not.toContainText(
            'Created by',
        );
        await expect(page.locator('.page').first()).not.toContainText(
            'Last updated by',
        );

        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit Northwind Co' }).click();
        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible();
        await expect(modal).not.toContainText('Created by');
        await expect(modal).not.toContainText('Last updated by');
        await expect(modal).not.toContainText(ALICE);
        await expect(modal).not.toContainText(BOB);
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
