// Intent success criterion 1: start Accountable with the one documented command,
// open it in a browser and land on the dashboard, with sample data on every
// screen. The tests start the app themselves (see helpers/app.ts), which runs
// the same backend + frontend processes as `npm run dev`, on ports of their own.
//
// Also covers the machine-checkable part of criterion 7: the dashboard has a
// line chart, a bar chart and a pipeline visual, and the brand fonts are used.

import { test, expect } from '../helpers/fixtures';
import { FRONTEND_PORT } from '../helpers/app';
import { usd } from '../helpers/format';

// The fixed sample data (backend/seed.py): 2 organizations, 4 contacts,
// 7 deals, 11 activities. Open-stage deal values: 1.2M + 3M + 2.5M + 7.5M +
// 12M cents; expected revenue is value × probability per open deal.
const SAMPLE = {
    organizations: 2,
    contacts: 4,
    deals: 7,
    activities: 11,
    openPipelineCents: 1200000 + 3000000 + 2500000 + 7500000 + 12000000,
    expectedRevenueCents: 120000 + 300000 + 625000 + 3750000 + 9000000,
    followUpsDue: 2, // the seed has one upcoming and one overdue follow-up
};

function metricValue(page: import('@playwright/test').Page, label: string) {
    return page.locator('.metric').filter({ hasText: label }).locator('.value');
}

function navLink(page: import('@playwright/test').Page, name: string) {
    return page
        .locator('nav[aria-label="Main"]')
        .getByRole('link', { name, exact: true });
}

test.describe('Starting the app (criterion 1)', () => {
    test('lands on the dashboard with the sample data at a glance', async ({
        page,
    }) => {
        await page.goto('/');

        await expect(page).toHaveTitle('Accountable');
        await expect(
            page.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeVisible();

        // Headline metrics match the sample data.
        await expect(metricValue(page, 'Open pipeline')).toHaveText(
            usd(SAMPLE.openPipelineCents),
        );
        await expect(metricValue(page, 'Expected revenue')).toHaveText(
            usd(SAMPLE.expectedRevenueCents),
        );
        await expect(metricValue(page, 'Follow-ups due')).toHaveText(
            String(SAMPLE.followUpsDue),
        );

        // The dashboard visuals (criterion 7): line chart, bar chart, pipeline.
        await expect(page.getByTestId('line-chart')).toBeVisible();
        await expect(page.getByTestId('bar-chart')).toBeVisible();
        await expect(page.getByTestId('pipeline-visual')).toBeVisible();

        // Recent activity lists every sample activity; follow-ups split into
        // upcoming and overdue sections.
        await expect(page.locator('.activity-list .activity-item')).toHaveCount(
            SAMPLE.activities,
        );
        await expect(page.locator('.followup-list')).toHaveCount(2);
    });

    test('every screen shows the sample data', async ({ page }) => {
        await page.goto('/');
        // Organizations: the two sample organizations.
        await navLink(page, 'Organizations').click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Organizations' }),
        ).toBeVisible();
        await expect(page.locator('table tbody tr')).toHaveCount(
            SAMPLE.organizations,
        );
        await expect(page.locator('table tbody tr')).toContainText([
            'Acme Corp',
            'Globex',
        ]);

        // Contacts: one at each of the three statuses, plus one qualified.
        await navLink(page, 'Contacts').click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Contacts' }),
        ).toBeVisible();
        await expect(page.locator('table tbody tr')).toHaveCount(
            SAMPLE.contacts,
        );
        for (const name of [
            'Dana Reed',
            'Sam Lee',
            'Robin Park',
            'Casey Morris',
        ]) {
            await expect(
                page.locator('table tbody tr').filter({ hasText: name }),
            ).toHaveCount(1);
        }

        // Deals: seven, across the stages.
        await navLink(page, 'Deals').click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Deals' }),
        ).toBeVisible();
        await expect(page.locator('table tbody tr')).toHaveCount(SAMPLE.deals);
        await expect(page.locator('table tbody tr')).toContainText([
            'Acme ERP rollout',
            'Globex line upgrade',
        ]);

        // Pipeline: every deal is a card, one column per stage.
        await navLink(page, 'Pipeline').click();
        await expect(
            page.getByRole('heading', { name: 'Pipeline', level: 1 }).first(),
        ).toBeVisible();
        await expect(page.locator('.pipeline-card')).toHaveCount(SAMPLE.deals);
        await expect(page.locator('.pipeline-column-count')).toHaveText([
            '2 deals', // new
            '1 deal', // qualified
            '1 deal', // proposal
            '1 deal', // negotiation
            '1 deal', // won
            '1 deal', // lost
        ]);

        // Recycle bin: empty to start with.
        await navLink(page, 'Recycle bin').click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Recycle bin' }),
        ).toBeVisible();
        await expect(page.locator('.empty-state')).toContainText(
            'The recycle bin is empty.',
        );
    });

    test('the app follows the brand: fonts and dashboard visuals', async ({
        page,
    }) => {
        await page.goto('/');
        await expect(
            page.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeVisible();

        // The brand fonts are in the font stack (loaded from Google Fonts when
        // online, with system fallbacks when offline — docs/intent.md).
        const bodyFont = await page.evaluate(
            () => getComputedStyle(document.body).fontFamily,
        );
        expect(bodyFont).toContain('Instrument Sans');
        const brandFont = await page.evaluate(
            () =>
                getComputedStyle(document.querySelector('.brand') as Element)
                    .fontFamily,
        );
        expect(brandFont).toContain('Instrument');

        // All six sections are reachable from the navigation.
        for (const name of [
            'Dashboard',
            'Organizations',
            'Contacts',
            'Deals',
            'Pipeline',
            'Recycle bin',
        ]) {
            await navLink(page, name).click();
            await expect(
                page.locator('nav[aria-label="Main"] a[aria-current="page"]'),
            ).toHaveText(name);
        }
    });
});
