// Intent success criteria 5 and 6: an activity or follow-up logged on a contact
// or deal appears in its timeline, newest first, and so does an entry for each
// change of stage; follow-ups show on the dashboard as upcoming or overdue until
// they're marked done; the dashboard's figures match the data, and they reflect
// a deal marked won or lost and a follow-up added or done.

import { test, expect } from '../helpers/fixtures';
import { FRONTEND_PORT } from '../helpers/app';
import { currentMonth, dateString, usd } from '../helpers/format';

const API = `http://localhost:${FRONTEND_PORT}/api`;

const OPEN_STAGES = new Set(['new', 'qualified', 'proposal', 'negotiation']);

function metricValue(page: import('@playwright/test').Page, label: string) {
    return page.locator('.metric').filter({ hasText: label }).locator('.value');
}

async function apiGet<T>(
    page: import('@playwright/test').Page,
    path: string,
): Promise<T> {
    const response = await page.request.get(`${API}${path}`);
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as T;
}

interface DealRow {
    id: number;
    name: string;
    stage: string;
    value_cents: number;
    probability: number;
    expected_close_date: string | null;
}

test.describe('Dashboard figures match the data (criterion 6)', () => {
    test('the headline figures match the underlying data', async ({ page }) => {
        await page.goto('/');
        await expect(metricValue(page, 'Open pipeline')).toBeVisible();

        // Compute the expected figures from the API and compare with the screen.
        const deals = await apiGet<DealRow[]>(page, '/deals');
        const openDeals = deals.filter((deal) => OPEN_STAGES.has(deal.stage));
        const openValueCents = openDeals.reduce(
            (sum, deal) => sum + deal.value_cents,
            0,
        );
        const expectedCents = openDeals.reduce(
            (sum, deal) =>
                sum + Math.round((deal.value_cents * deal.probability) / 100),
            0,
        );
        const dashboard = await apiGet<{
            won_revenue_by_month: Array<{
                month: string;
                won_value_cents: number;
            }>;
            upcoming_follow_ups: unknown[];
            overdue_follow_ups: unknown[];
        }>(page, '/dashboard');
        const followUps =
            dashboard.upcoming_follow_ups.length +
            dashboard.overdue_follow_ups.length;
        const wonThisMonth =
            dashboard.won_revenue_by_month.find(
                (row) => row.month === currentMonth(),
            )?.won_value_cents ?? 0;
        const today = dateString();
        const lateCount = openDeals.filter(
            (deal) =>
                deal.expected_close_date !== null &&
                deal.expected_close_date < today,
        ).length;

        await expect(metricValue(page, 'Open pipeline')).toHaveText(
            usd(openValueCents),
        );
        await expect(metricValue(page, 'Expected revenue')).toHaveText(
            usd(expectedCents),
        );
        await expect(metricValue(page, 'Won this month')).toHaveText(
            usd(wonThisMonth),
        );
        await expect(metricValue(page, 'Follow-ups due')).toHaveText(
            String(followUps),
        );
        await expect(metricValue(page, 'Deals running late')).toHaveText(
            String(lateCount),
        );
    });

    test('the figures reflect a deal marked won or lost', async ({ page }) => {
        await page.goto('/');
        await expect(metricValue(page, 'Open pipeline')).toBeVisible();
        // Baselines come from the API, not the screen: the dashboard metrics
        // render $0.00 until their fetch resolves, so reading them off the
        // screen races the load. (The sibling test above computes its figures
        // from the API for the same reason.)
        const dealsBefore = await apiGet<DealRow[]>(page, '/deals');
        const openBefore = dealsBefore
            .filter((deal) => OPEN_STAGES.has(deal.stage))
            .reduce((sum, deal) => sum + deal.value_cents, 0);
        const dashboardBefore = await apiGet<{
            won_revenue_by_month: Array<{
                month: string;
                won_value_cents: number;
            }>;
        }>(page, '/dashboard');
        const wonBefore =
            dashboardBefore.won_revenue_by_month.find(
                (row) => row.month === currentMonth(),
            )?.won_value_cents ?? 0;

        // Mark Acme training ($12,000.00, New) as won, closing it today.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Deals' })
            .click();
        await page.getByRole('button', { name: 'Edit Acme training' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.locator('#deal-stage').selectOption('won');
        // The deal takes the Won stage's probability.
        await expect(dialog.locator('#deal-probability')).toHaveValue('100');
        await dialog.locator('#deal-actual-close').fill(dateString(0));
        await dialog.getByRole('button', { name: 'Save deal' }).click();
        await expect(page.locator('.toast')).toContainText(
            'Saved Acme training.',
        );

        // The dashboard reflects it: won this month and the funnel's Won figure grew,
        // the open pipeline shrank.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Dashboard' })
            .click();
        await expect(metricValue(page, 'Won this month')).toHaveText(
            usd(wonBefore + 1200000),
        );
        await expect(metricValue(page, 'Open pipeline')).toHaveText(
            usd(openBefore - 1200000),
        );
        await expect(
            page.locator('.leg-item').filter({ hasText: 'Won —' }),
        ).toContainText(usd(4500000 + 1200000));

        // Mark Globex line upgrade ($120,000.00, Negotiation) as lost.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Deals' })
            .click();
        await page
            .getByRole('button', { name: 'Edit Globex line upgrade' })
            .click();
        await page.locator('#deal-stage').selectOption('lost');
        await expect(page.locator('#deal-probability')).toHaveValue('0');
        await page.getByRole('button', { name: 'Save deal' }).click();

        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Dashboard' })
            .click();
        await expect(metricValue(page, 'Open pipeline')).toHaveText(
            usd(openBefore - 1200000 - 12000000),
        );
        await expect(
            page.locator('.leg-item').filter({ hasText: 'Lost —' }),
        ).toContainText(usd(800000 + 12000000));
    });

    test('the figures reflect a follow-up added and done', async ({ page }) => {
        await page.goto('/');
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('2');

        // Log an activity with a follow-up date on a contact: it becomes a task.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Contacts' })
            .click();
        await page.getByRole('link', { name: 'Dana Reed' }).click();
        await page.getByRole('button', { name: 'Log activity' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.locator('#activity-type').selectOption('call');
        await dialog
            .locator('#activity-description')
            .fill('Call about the renewal.');
        await dialog.locator('#activity-follow-up').fill(dateString(1));
        await dialog.getByRole('button', { name: 'Save activity' }).click();
        await expect(page.locator('.toast')).toContainText('Activity logged.');

        // The dashboard shows it as an upcoming follow-up…
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Dashboard' })
            .click();
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('3');
        const upcoming = page.locator('.followup-list').first();
        await expect(upcoming).toContainText('Call about the renewal.');
        await expect(upcoming).toContainText('Due tomorrow');

        // …and it goes away when it's marked done.
        await upcoming
            .locator('.followup-item', { hasText: 'Call about the renewal.' })
            .getByRole('button', { name: /Mark .* done/ })
            .click();
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('2');
        await expect(upcoming).not.toContainText('Call about the renewal.');

        // The done state is kept after a refresh.
        await page.reload();
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('2');
    });
});

test.describe('Follow-ups upcoming/overdue until done (criterion 5)', () => {
    test('the sample follow-ups show as upcoming and overdue, until done', async ({
        page,
    }) => {
        await page.goto('/');
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('2');
        await expect(page.locator('.metric-follow-ups-due')).toContainText(
            '1 overdue',
        );

        // The seed has one upcoming and one overdue follow-up.
        const upcoming = page.locator('.followup-list').first();
        const overdue = page.locator('.followup-list').nth(1);
        await expect(upcoming).toContainText(
            'Sent proposal follow-up to Sam Lee.',
        );
        await expect(overdue).toContainText(
            'Robin Park is evaluating vendors for Q3.',
        );
        await expect(overdue).toContainText('Overdue');

        // Marking the overdue one done removes it from the dashboard…
        await overdue
            .locator('.followup-item', {
                hasText: 'Robin Park is evaluating vendors for Q3.',
            })
            .getByRole('button', { name: /Mark .* done/ })
            .click();
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('1');
        await expect(page.locator('.followup-list')).toHaveCount(1);

        // …and it stays done after a refresh.
        await page.reload();
        await expect(metricValue(page, 'Follow-ups due')).toHaveText('1');
        await expect(page.locator('.followup-list')).toHaveCount(1);
    });
});

test.describe('Timelines (criterion 5)', () => {
    test('activity logged on a contact appears in its timeline, newest first', async ({
        page,
    }) => {
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Dana Reed' }).click();

        // Log two activities with clearly different "when it happened" values.
        await page.getByRole('button', { name: 'Log activity' }).click();
        let dialog = page.getByRole('dialog');
        await dialog.locator('#activity-description').fill('Early note.');
        await dialog.locator('#activity-happened-at').fill('2020-01-01T09:00');
        await dialog.getByRole('button', { name: 'Save activity' }).click();

        await page.getByRole('button', { name: 'Log activity' }).click();
        dialog = page.getByRole('dialog');
        await dialog.locator('#activity-description').fill('Later note.');
        await dialog.locator('#activity-happened-at').fill('2020-06-01T09:00');
        await dialog.getByRole('button', { name: 'Save activity' }).click();

        // The timeline is newest first: the sample call (now) leads, then the later
        // note, then the early note.
        const items = page.locator('.timeline .timeline-item');
        await expect(items).toHaveCount(3);
        await expect(items.nth(0)).toContainText(
            'Introductory call with Dana Reed.',
        );
        await expect(items.nth(1)).toContainText('Later note.');
        await expect(items.nth(2)).toContainText('Early note.');

        // The new activities are kept after a refresh.
        await page.reload();
        await expect(items).toHaveCount(3);
        await expect(items.nth(1)).toContainText('Later note.');
    });

    test('a stage change writes a "Moved from X to Y" entry in the deal timeline and the dashboard', async ({
        page,
    }) => {
        await page.goto('/pipeline');

        // Drag Acme training from New to Qualified.
        page.on('dialog', async (dialog) => {
            await dialog.accept('25');
        });
        await page
            .locator('.pipeline-card', { hasText: 'Acme training' })
            .dragTo(
                page.locator(
                    '[data-testid="pipeline-column-qualified"] .pipeline-column-deals',
                ),
            );

        // The deal's timeline shows the stage change, newest first…
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Deals' })
            .click();
        await page.getByRole('link', { name: 'Acme training' }).click();
        const items = page.locator('.timeline .timeline-item');
        await expect(items.first()).toContainText(
            'Moved from new to qualified',
        );
        // …and the seeded activity for this deal follows.
        await expect(items.nth(1)).toContainText(
            'Pricing sheet sent for Acme training.',
        );

        // The dashboard's recent activity shows it too, tagged as a stage change.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Dashboard' })
            .click();
        const recent = page.locator('.activity-list .activity-item').first();
        await expect(recent).toContainText('Moved from new to qualified');
        await expect(recent).toContainText('Stage change');
    });

    test('stage-change entries also appear on the main contact\u2019s timeline', async ({
        page,
    }) => {
        // Robin Park is the main contact on Globex line upgrade. Moving that deal
        // writes a stage-change entry she can see on her timeline.
        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Edit Globex line upgrade' })
            .click();
        await page.locator('#deal-stage').selectOption('won');
        await page.getByRole('button', { name: 'Save deal' }).click();

        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Contacts' })
            .click();
        await page
            .locator('table tbody tr')
            .filter({ hasText: 'Robin Park' })
            .getByRole('link', { name: 'Robin Park', exact: true })
            .first()
            .click();
        await expect(
            page.locator('.timeline .timeline-item').first(),
        ).toContainText('Moved from negotiation to won');
    });
});
