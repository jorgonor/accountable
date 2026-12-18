// Intent success criterion 3: contacts can be filtered by status, and each
// record's page shows the records it's linked to.

import { test, expect } from '../helpers/fixtures';

function rows(page: import('@playwright/test').Page) {
    return page.locator('table tbody tr');
}

test.describe('Contact status filter (criterion 3)', () => {
    test('filters contacts by status', async ({ page }) => {
        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(4);

        // The filter is a row of chips; the active one is pressed.
        const filter = page.locator('.filter-row');
        await expect(
            filter.getByRole('button', { name: 'All' }),
        ).toHaveAttribute('aria-pressed', 'true');

        // Leads.
        await filter.getByRole('button', { name: 'Lead', exact: true }).click();
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Robin Park');
        await expect(page).toHaveURL(/[?&]status=lead\b/);

        // Qualified contacts.
        await filter
            .getByRole('button', { name: 'Qualified', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(2);
        await expect(rows(page).filter({ hasText: 'Sam Lee' })).toHaveCount(1);
        await expect(
            rows(page).filter({ hasText: 'Casey Morris' }),
        ).toHaveCount(1);

        // Customers.
        await filter
            .getByRole('button', { name: 'Customer', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Dana Reed');

        // Back to all.
        await filter.getByRole('button', { name: 'All' }).click();
        await expect(rows(page)).toHaveCount(4);
    });

    test('the status filter survives a refresh', async ({ page }) => {
        await page.goto('/contacts');
        await page
            .locator('.filter-row')
            .getByRole('button', { name: 'Lead', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(1);

        await page.reload();
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Robin Park');
    });
});

test.describe('Linked records on detail pages (criterion 3)', () => {
    test('the contact detail page shows the organization and the deals', async ({
        page,
    }) => {
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Dana Reed' }).click();

        await expect(
            page.getByRole('heading', { level: 1, name: 'Dana Reed' }),
        ).toBeVisible();
        const details = page.locator('.detail-grid');
        await expect(
            details.locator('div').filter({ hasText: 'Status' }),
        ).toContainText('Customer');
        // Dana is the main contact on two Acme deals.
        await expect(
            details.locator('div').filter({ hasText: 'Main contact on deals' }),
        ).toContainText('2');

        // The organization is linked; following the link shows the organization.
        const orgLink = details
            .locator('dd')
            .filter({ hasText: 'Acme Corp' })
            .getByRole('link');
        await expect(orgLink).toBeVisible();
        await orgLink.click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Acme Corp' }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: /^Contacts/ }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: /^Deals/ }),
        ).toBeVisible();
    });

    test('the contact timeline shows what has happened with the contact', async ({
        page,
    }) => {
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Robin Park' }).click();

        // Robin has one activity in the sample data; it is on her timeline.
        const timeline = page.locator('.timeline .timeline-item');
        await expect(timeline).toHaveCount(1);
        await expect(timeline.first()).toContainText(
            'Robin Park is evaluating vendors for Q3.',
        );
        // The follow-up date shows too (the seed set one, now overdue).
        await expect(timeline.first()).toContainText('Follow-up:');
    });

    test('the deal detail page shows its organization and main contact', async ({
        page,
    }) => {
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Globex line upgrade' }).click();

        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'Globex line upgrade',
            }),
        ).toBeVisible();
        const details = page.locator('.detail-grid');
        await expect(
            details.locator('div').filter({ hasText: 'Stage' }),
        ).toContainText('Negotiation');
        await expect(
            details.locator('div').filter({ hasText: 'Value' }),
        ).toContainText('$120,000.00');
        await expect(
            details.locator('div').filter({ hasText: 'Probability of close' }),
        ).toContainText('75%');

        // The organization and the main contact are linked.
        await expect(
            details
                .locator('dd')
                .filter({ hasText: 'Globex' })
                .getByRole('link'),
        ).toBeVisible();
        await details
            .locator('dd')
            .filter({ hasText: 'Robin Park' })
            .getByRole('link')
            .click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Robin Park' }),
        ).toBeVisible();
    });

    test('the deal timeline shows its activities', async ({ page }) => {
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Acme ERP rollout' }).click();

        // The seed logged one activity against this deal; the timeline heading
        // counts them.
        await expect(
            page.getByRole('heading', { name: /^Timeline/ }),
        ).toContainText('1');
        await expect(page.locator('.timeline .timeline-item')).toHaveCount(1);
        await expect(
            page.locator('.timeline .timeline-item').first(),
        ).toContainText('Proposal submitted for Acme ERP rollout.');
    });

    test('the organization detail page shows its contacts and deals', async ({
        page,
    }) => {
        await page.goto('/organizations');
        await page.getByRole('link', { name: 'Acme Corp' }).click();

        await expect(
            page.getByRole('heading', { level: 1, name: 'Acme Corp' }),
        ).toBeVisible();
        // Acme has two contacts and three deals in the sample data.
        await expect(
            page.getByRole('heading', { name: /^Contacts/ }),
        ).toContainText('2');
        await expect(
            page.getByRole('heading', { name: /^Deals/ }),
        ).toContainText('3');
        await expect(
            page.locator('table').first().locator('tbody tr'),
        ).toHaveCount(2);
        await expect(
            page.locator('table').nth(1).locator('tbody tr'),
        ).toHaveCount(3);
    });
});
