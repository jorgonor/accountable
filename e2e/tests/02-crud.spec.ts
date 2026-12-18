// Intent success criterion 2: organizations, contacts and deals can each be
// added, found by searching, sorted, edited and deleted from their tables;
// every change is still there after a refresh and after a restart; deleting asks
// first; the reset command (npm run seed) brings back the sample data.

import { test, expect } from '../helpers/fixtures';
import { resetToSampleData, restartBackend } from '../helpers/app';
import { dateString, usd } from '../helpers/format';

function rows(page: import('@playwright/test').Page) {
    return page.locator('table tbody tr');
}

function rowNamed(page: import('@playwright/test').Page, name: string) {
    return rows(page).filter({ hasText: name });
}

function dialog(page: import('@playwright/test').Page) {
    return page.getByRole('dialog');
}

test.describe('Organizations: add, search, sort, edit, delete (criterion 2)', () => {
    test('adds an organization', async ({ page }) => {
        await page.goto('/organizations');
        await page
            .getByRole('button', { name: 'Add organization', exact: true })
            .click();

        await expect(dialog(page)).toContainText('Add organization');
        await page.fill('#org-name', 'Initech');
        await page.fill('#org-website', 'https://initech.example');
        await page.fill('#org-industry', 'Legal');
        await page.fill('#org-notes', 'Added by the e2e test.');
        await page.getByRole('button', { name: 'Save organization' }).click();

        await expect(page.locator('.toast')).toContainText('Added Initech.');
        await expect(rows(page)).toHaveCount(3);
        await expect(rowNamed(page, 'Initech')).toBeVisible();
        // The new organization's details are on its detail page.
        await rowNamed(page, 'Initech')
            .getByRole('link', { name: 'Initech', exact: true })
            .click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Initech' }),
        ).toBeVisible();
    });

    test('searches organizations', async ({ page }) => {
        await page.goto('/organizations');
        await expect(rows(page)).toHaveCount(2);

        await page.getByPlaceholder('Search organizations').fill('acme');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Acme Corp');

        // Search is case-insensitive and matches other fields too.
        await page
            .getByPlaceholder('Search organizations')
            .fill('MANUFACTURING');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Globex');

        // No matches shows an empty state.
        await page.getByPlaceholder('Search organizations').fill('zzz');
        await expect(page.locator('.empty-state')).toContainText('No matches');

        // Clearing the search brings everything back.
        await page.getByPlaceholder('Search organizations').fill('');
        await expect(rows(page)).toHaveCount(2);
    });

    test('sorts organizations by clicking a heading', async ({ page }) => {
        await page.goto('/organizations');
        // Default sort is by name: Acme Corp first.
        await expect(rows(page).first()).toContainText('Acme Corp');

        const industryHeading = page.locator('th', { hasText: 'Industry' });
        await industryHeading.locator('button').click();
        await expect(industryHeading).toHaveAttribute('aria-sort', 'ascending');
        // Manufacturing (Globex) sorts before Technology (Acme Corp).
        await expect(rows(page).first()).toContainText('Globex');

        await industryHeading.locator('button').click();
        await expect(industryHeading).toHaveAttribute(
            'aria-sort',
            'descending',
        );
        await expect(rows(page).first()).toContainText('Acme Corp');
    });

    test('edits an organization', async ({ page }) => {
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit Acme Corp' }).click();

        await expect(dialog(page)).toContainText('Edit organization');
        await expect(page.locator('#org-name')).toHaveValue('Acme Corp');
        await page.fill('#org-name', 'Acme Corporation');
        await page.getByRole('button', { name: 'Save organization' }).click();

        await expect(page.locator('.toast')).toContainText(
            'Saved Acme Corporation.',
        );
        await expect(rows(page)).toHaveCount(2);
        await expect(rowNamed(page, 'Acme Corporation')).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Acme Corp', exact: true }),
        ).toHaveCount(0);

        // The change is kept after a refresh.
        await page.reload();
        await expect(rowNamed(page, 'Acme Corporation')).toBeVisible();
    });

    test('deleting asks first, then soft-deletes the organization and its linked records', async ({
        page,
    }) => {
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Delete Globex' }).click();

        // Deleting asks first, and says what will happen to the linked records.
        await expect(dialog(page)).toContainText('Delete Globex?');
        await expect(dialog(page)).toContainText('2 contacts');
        await expect(dialog(page)).toContainText('4 deals');

        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Deleted Globex and its linked records.',
        );
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Acme Corp');

        // The cascade is visible on the other screens.
        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(2);
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(3);

        // Soft-deleted records wait in the recycle bin.
        await page.goto('/recycle-bin');
        await expect(
            page
                .locator('.bin-section')
                .filter({
                    has: page.getByRole('heading', {
                        name: 'Organizations',
                        exact: true,
                    }),
                })
                .locator('.bin-item-name')
                .filter({ hasText: 'Globex' }),
        ).toContainText('Globex');
    });

    test('cancelling the delete confirmation keeps the organization', async ({
        page,
    }) => {
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Delete Globex' }).click();
        await expect(dialog(page)).toContainText('Delete Globex?');
        await dialog(page).getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog(page)).toBeHidden();
        await expect(rows(page)).toHaveCount(2);
    });
});

test.describe('Contacts: add, search, sort, edit, delete (criterion 2)', () => {
    test('adds a contact', async ({ page }) => {
        await page.goto('/contacts');
        await page
            .getByRole('button', { name: 'Add contact', exact: true })
            .click();

        await expect(dialog(page)).toContainText('Add contact');
        await page.fill('#contact-name', 'Pat Alvarez');
        await page
            .locator('#contact-organization')
            .selectOption({ label: 'Globex' });
        await page.fill('#contact-email', 'pat@globex.example');
        await page.fill('#contact-phone', '+1-555-0301');
        await page.fill('#contact-job-title', 'Buyer');
        await page.locator('#contact-status').selectOption('lead');
        await page.getByRole('button', { name: 'Save contact' }).click();

        await expect(page.locator('.toast')).toContainText(
            'Added Pat Alvarez.',
        );
        await expect(rows(page)).toHaveCount(5);
        const pat = rowNamed(page, 'Pat Alvarez');
        await expect(pat).toBeVisible();
        await expect(pat).toContainText('Globex');
        await expect(pat).toContainText('Lead');
    });

    test('searches contacts', async ({ page }) => {
        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(4);

        await page.getByPlaceholder('Search contacts').fill('dana');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Dana Reed');

        // Search also matches email and organization.
        await page.getByPlaceholder('Search contacts').fill('globex.example');
        await expect(rows(page)).toHaveCount(2);

        await page.getByPlaceholder('Search contacts').fill('');
        await expect(rows(page)).toHaveCount(4);
    });

    test('sorts contacts by clicking a heading', async ({ page }) => {
        await page.goto('/contacts');
        // Default sort is by name: Casey Morris first.
        await expect(rows(page).first()).toContainText('Casey Morris');

        const nameHeading = page.locator('th', { hasText: 'Name' });
        await nameHeading.locator('button').click();
        await expect(nameHeading).toHaveAttribute('aria-sort', 'descending');
        await expect(rows(page).first()).toContainText('Sam Lee');
    });

    test('edits a contact', async ({ page }) => {
        await page.goto('/contacts');
        await page.getByRole('button', { name: 'Edit Casey Morris' }).click();

        await expect(dialog(page)).toContainText('Edit contact');
        await page.fill('#contact-job-title', 'Senior Plant Manager');
        await page.locator('#contact-status').selectOption('customer');
        await page.getByRole('button', { name: 'Save contact' }).click();

        await expect(page.locator('.toast')).toContainText(
            'Saved Casey Morris.',
        );
        const casey = rowNamed(page, 'Casey Morris');
        await expect(casey).toContainText('Senior Plant Manager');
        await expect(casey).toContainText('Customer');

        await page.reload();
        await expect(rowNamed(page, 'Casey Morris')).toContainText('Customer');
    });

    test('deleting asks first, then soft-deletes the contact', async ({
        page,
    }) => {
        await page.goto('/contacts');

        // A contact that is the main contact of active deals cannot be deleted yet:
        // only orphan contacts reach the recycle bin.
        await page.getByRole('button', { name: 'Delete Robin Park' }).click();
        await expect(page.getByRole('alert')).toContainText('Cannot delete');

        // Delete those deals first (they go to the recycle bin too).
        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Delete Globex line upgrade' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Delete Globex maintenance' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();

        // Now Robin Park has no active deals: deleting succeeds.
        await page.goto('/contacts');
        await page.getByRole('button', { name: 'Delete Robin Park' }).click();
        await expect(dialog(page)).toContainText('Delete Robin Park?');
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Deleted Robin Park.',
        );
        await expect(rows(page)).toHaveCount(3);
        await expect(rowNamed(page, 'Robin Park')).toHaveCount(0);

        // The deleted contact waits in the recycle bin.
        await page.goto('/recycle-bin');
        await expect(
            page
                .locator('.bin-section')
                .filter({
                    has: page.getByRole('heading', {
                        name: 'Contacts',
                        exact: true,
                    }),
                })
                .locator('.bin-item-name')
                .filter({ hasText: 'Robin Park' }),
        ).toContainText('Robin Park');
    });
});

test.describe('Deals: add, search, sort, edit, delete (criterion 2)', () => {
    test('adds a deal, with the stage setting the probability', async ({
        page,
    }) => {
        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Add deal', exact: true })
            .click();

        await expect(dialog(page)).toContainText('Add deal');
        await page.fill('#deal-name', 'Initech pilot');
        await page
            .locator('#deal-organization')
            .selectOption({ label: 'Globex' });
        await page
            .locator('#deal-contact')
            .selectOption({ label: 'Robin Park' });

        // A new deal starts at the New stage with 10% probability.
        await expect(page.locator('#deal-stage')).toHaveValue('new');
        await expect(page.locator('#deal-probability')).toHaveValue('10');

        // Changing the stage sets that stage's usual probability.
        await page.locator('#deal-stage').selectOption('negotiation');
        await expect(page.locator('#deal-probability')).toHaveValue('75');
        await page.locator('#deal-stage').selectOption('new');
        await expect(page.locator('#deal-probability')).toHaveValue('10');

        await page.fill('#deal-value', '12500');
        await page.fill('#deal-expected-close', dateString(30));
        await page.getByRole('button', { name: 'Save deal' }).click();

        await expect(page.locator('.toast')).toContainText(
            'Added Initech pilot.',
        );
        await expect(rows(page)).toHaveCount(8);
        const deal = rowNamed(page, 'Initech pilot');
        await expect(deal).toContainText('Globex');
        await expect(deal).toContainText('Robin Park');
        await expect(deal).toContainText('New');
        await expect(deal).toContainText(usd(1250000));
        await expect(deal).toContainText('10%');
    });

    test('searches deals', async ({ page }) => {
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(7);

        await page.getByPlaceholder('Search deals').fill('Globex');
        await expect(rows(page)).toHaveCount(4);

        // Search also matches the stage.
        await page.getByPlaceholder('Search deals').fill('proposal');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Acme ERP rollout');

        await page.getByPlaceholder('Search deals').fill('');
        await expect(rows(page)).toHaveCount(7);
    });

    test('sorts deals by value', async ({ page }) => {
        await page.goto('/deals');
        // Default sort is by name: Acme ERP rollout first.
        await expect(rows(page).first()).toContainText('Acme ERP rollout');

        const valueHeading = page.locator('th', { hasText: 'Value' });
        await valueHeading.locator('button').click();
        await expect(valueHeading).toHaveAttribute('aria-sort', 'ascending');
        // Smallest value first: Globex audit ($8,000.00).
        await expect(rows(page).first()).toContainText('Globex audit');

        await valueHeading.locator('button').click();
        await expect(valueHeading).toHaveAttribute('aria-sort', 'descending');
        // Largest value first: Globex line upgrade ($120,000.00).
        await expect(rows(page).first()).toContainText('Globex line upgrade');
    });

    test('edits a deal', async ({ page }) => {
        await page.goto('/deals');
        await page.getByRole('button', { name: 'Edit Globex audit' }).click();

        await expect(dialog(page)).toContainText('Edit deal');
        await page.fill('#deal-name', 'Globex audit (renewed)');
        await page.fill('#deal-value', '9500');
        await page.getByRole('button', { name: 'Save deal' }).click();

        await expect(page.locator('.toast')).toContainText(
            'Saved Globex audit (renewed).',
        );
        const deal = rowNamed(page, 'Globex audit (renewed)');
        await expect(deal).toContainText(usd(950000));

        await page.reload();
        await expect(rowNamed(page, 'Globex audit (renewed)')).toBeVisible();
    });

    test('deleting asks first, then soft-deletes the deal and its activities', async ({
        page,
    }) => {
        await page.goto('/deals');
        await page.getByRole('button', { name: 'Delete Globex audit' }).click();

        // Deleting asks first, and says what will happen to the linked records.
        await expect(dialog(page)).toContainText('Delete Globex audit?');
        await expect(dialog(page)).toContainText('1 activity');

        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Deleted Globex audit.',
        );
        await expect(rows(page)).toHaveCount(6);
        await expect(rowNamed(page, 'Globex audit')).toHaveCount(0);

        // The deleted deal waits in the recycle bin.
        await page.goto('/recycle-bin');
        await expect(
            page
                .locator('.bin-section')
                .filter({
                    has: page.getByRole('heading', {
                        name: 'Deals',
                        exact: true,
                    }),
                })
                .locator('.bin-item-name')
                .filter({ hasText: 'Globex audit' }),
        ).toContainText('Globex audit');
    });
});

test.describe('Changes are kept (criterion 2)', () => {
    test('changes survive a refresh', async ({ page }) => {
        await page.goto('/organizations');
        await page
            .getByRole('button', { name: 'Add organization', exact: true })
            .click();
        await page.fill('#org-name', 'Umbrella');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(rows(page)).toHaveCount(3);

        await page.goto('/contacts');
        // Robin Park is the main contact of 2 active deals, so delete her deals first.
        await page.getByRole('button', { name: 'Delete Robin Park' }).click();
        await expect(page.getByRole('alert')).toContainText('Cannot delete');
        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Delete Globex line upgrade' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Delete Globex maintenance' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await page.goto('/contacts');
        await page.getByRole('button', { name: 'Delete Robin Park' }).click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(3);

        await page.reload();
        await expect(rows(page)).toHaveCount(3);
        await expect(rowNamed(page, 'Robin Park')).toHaveCount(0);

        await page.goto('/organizations');
        await expect(rows(page)).toHaveCount(3);
        await expect(rowNamed(page, 'Umbrella')).toBeVisible();
    });

    test(
        'changes survive an app restart',
        async ({ page }) => {
            // Make a change on each screen.
            await page.goto('/organizations');
            await page
                .getByRole('button', { name: 'Add organization', exact: true })
                .click();
            await page.fill('#org-name', 'Hooli');
            await page
                .getByRole('button', { name: 'Save organization' })
                .click();
            await expect(rows(page)).toHaveCount(3);

            await page.goto('/contacts');
            await page.getByRole('button', { name: 'Edit Dana Reed' }).click();
            await page.fill('#contact-phone', '+1-555-0999');
            await page.getByRole('button', { name: 'Save contact' }).click();

            await page.goto('/deals');
            await page
                .getByRole('button', { name: 'Delete Globex audit' })
                .click();
            await dialog(page)
                .getByRole('button', { name: 'Delete', exact: true })
                .click();
            await expect(rows(page)).toHaveCount(6);

            // Restart the app (the backend process is killed and started again).
            await restartBackend();
            await page.reload();

            // Every change is still there.
            await expect(
                page
                    .locator('nav[aria-label="Main"]')
                    .getByRole('link', { name: 'Organizations' }),
            ).toBeVisible();
            await page.goto('/organizations');
            await expect(rows(page)).toHaveCount(3);
            await expect(rowNamed(page, 'Hooli')).toBeVisible();

            await page.goto('/contacts');
            await expect(rows(page)).toHaveCount(4);
            await page
                .getByRole('link', { name: 'Dana Reed', exact: true })
                .click();
            await expect(page.getByText('+1-555-0999')).toBeVisible();

            await page.goto('/deals');
            await expect(rows(page)).toHaveCount(6);
            await expect(rowNamed(page, 'Globex audit')).toHaveCount(0);
        },
        { timeout: 120_000 },
    );

    test('npm run seed brings back the sample data', async ({ page }) => {
        // Change the data: add an organization, delete a deal, edit a contact.
        await page.goto('/organizations');
        await page
            .getByRole('button', { name: 'Add organization', exact: true })
            .click();
        await page.fill('#org-name', 'Stark Industries');
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(rows(page)).toHaveCount(3);

        await page.goto('/deals');
        await page.getByRole('button', { name: 'Delete Globex audit' }).click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(6);

        // The documented reset command brings the sample data back.
        await resetToSampleData();
        await page.reload();
        await page.goto('/organizations');

        await expect(rows(page)).toHaveCount(2);
        await expect(rowNamed(page, 'Stark Industries')).toHaveCount(0);

        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(4);

        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(7);
        await expect(rowNamed(page, 'Globex audit')).toBeVisible();

        // The recycle bin is empty again.
        await page.goto('/recycle-bin');
        await expect(page.locator('.empty-state')).toContainText(
            'The recycle bin is empty.',
        );
    });
});
