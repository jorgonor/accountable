// Intent success criterion 4: dragging a deal to another column on the pipeline
// changes its stage and its probability of close, and the deals list shows both.
// A card dropped anywhere in a column, including higher or lower in its own
// column, stays there after a refresh. The board's and the columns' totals and
// expected revenue change as soon as the card moves. A deal added in a column
// starts at that stage, and late deals stand out.

import { test, expect } from '../helpers/fixtures';
import { FRONTEND_PORT } from '../helpers/app';
import { dateString } from '../helpers/format';

const API = `http://localhost:${FRONTEND_PORT}/api`;

const OPEN_STAGES = new Set(['new', 'qualified', 'proposal', 'negotiation']);

interface DealRow {
    stage: string;
    expected_close_date: string | null;
}

function column(page: import('@playwright/test').Page, stage: string) {
    return page.locator(`[data-testid="pipeline-column-${stage}"]`);
}

function cardIn(
    page: import('@playwright/test').Page,
    stage: string,
    name: string,
) {
    return column(page, stage)
        .locator('.pipeline-card')
        .filter({ hasText: name });
}

// Reads a column's totals text ("$30,000.00 value" / "$3,000.00 expected").
async function columnTotals(
    page: import('@playwright/test').Page,
    stage: string,
) {
    const totals = column(page, stage).locator('.pipeline-total');
    return {
        value: (await totals.nth(0).innerText()).trim(),
        expected: (await totals.nth(1).innerText()).trim(),
    };
}

test.describe('Pipeline board (criterion 4)', () => {
    test('dragging a card to another column changes its stage and probability', async ({
        page,
    }) => {
        await page.goto('/pipeline');

        // The board starts with the sample data: Acme training is in New.
        await expect(cardIn(page, 'new', 'Acme training')).toBeVisible();
        await expect(cardIn(page, 'qualified', 'Acme training')).toHaveCount(0);

        // Dragging between columns asks for the probability of close.
        const prompts: string[] = [];
        page.on('dialog', async (dialog) => {
            prompts.push(dialog.message());
            await dialog.accept('42');
        });
        await page
            .locator('.pipeline-card', { hasText: 'Acme training' })
            .dragTo(
                column(page, 'qualified').locator('.pipeline-column-deals'),
            );

        // The prompt named the target stage.
        await expect.poll(() => prompts).toHaveLength(1);
        expect(prompts[0]).toContain(
            'Probability of close for stage "Qualified"',
        );

        // The card moved to the Qualified column…
        await expect(cardIn(page, 'qualified', 'Acme training')).toBeVisible();
        await expect(cardIn(page, 'new', 'Acme training')).toHaveCount(0);

        // Wait for the stage change to be persisted: the toast only appears after
        // `api.deals.update` completes, so the deals list won't show stale data.
        await expect(page.locator('.toast')).toContainText(
            'Moved Acme training to Qualified.',
        );

        // …and the deals list shows both the new stage and the new probability.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Deals' })
            .click();
        const row = page
            .locator('table tbody tr')
            .filter({ hasText: 'Acme training' });
        await expect(row).toContainText('Qualified');
        await expect(row).toContainText('42%');

        // The move is kept after a refresh.
        await page.reload();
        await expect(
            page.locator('table tbody tr').filter({ hasText: 'Acme training' }),
        ).toContainText('Qualified');
        await expect(
            page.locator('table tbody tr').filter({ hasText: 'Acme training' }),
        ).toContainText('42%');

        // And on the board itself.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Pipeline' })
            .click();
        await expect(cardIn(page, 'qualified', 'Acme training')).toBeVisible();
    });

    test('a card dropped higher in its own column stays there after a refresh', async ({
        page,
    }) => {
        await page.goto('/pipeline');

        // The New column holds Acme training above Globex consulting (by position).
        const newCards = column(page, 'new').locator('.pipeline-card');
        await expect(newCards).toHaveCount(2);
        await expect(newCards.first()).toContainText('Acme training');
        await expect(newCards.nth(1)).toContainText('Globex consulting');

        // Drag Globex consulting above Acme training: within a column there is no
        // probability prompt — the drop just reorders.
        await page
            .locator('.pipeline-card', { hasText: 'Globex consulting' })
            .dragTo(
                column(page, 'new')
                    .locator('.pipeline-card')
                    .filter({ hasText: 'Acme training' }),
            );

        await expect(newCards.first()).toContainText('Globex consulting');
        await expect(newCards.nth(1)).toContainText('Acme training');

        // The new order is kept after a refresh.
        await page.reload();
        await expect(newCards.first()).toContainText('Globex consulting');
        await expect(newCards.nth(1)).toContainText('Acme training');
    });

    test('a card dropped on the separator after another card lands after it', async ({
        page,
    }) => {
        await page.goto('/pipeline');

        // The New column holds Acme training above Globex consulting. Between
        // and around the cards are drop separators at least 12px high, so
        // aiming between cards lands on a separator, not on a card.
        const newCards = column(page, 'new').locator('.pipeline-card');
        await expect(newCards).toHaveCount(2);
        await expect(newCards.first()).toContainText('Acme training');
        await expect(newCards.nth(1)).toContainText('Globex consulting');

        const trailingSeparator = page.getByTestId(
            'pipeline-drop-separator-new-2',
        );
        await expect(trailingSeparator).toBeVisible();
        const box = await trailingSeparator.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(12);

        // Drag Acme training onto the separator below Globex consulting: it
        // lands after Globex, and stays there after a refresh. Scroll the
        // separator into view first: scrolling while the mouse button is
        // down cancels the native drag.
        await trailingSeparator.scrollIntoViewIfNeeded();
        await page
            .locator('.pipeline-card', { hasText: 'Acme training' })
            .dragTo(trailingSeparator);

        await expect(newCards.first()).toContainText('Globex consulting');
        await expect(newCards.nth(1)).toContainText('Acme training');

        await page.reload();
        await expect(newCards.first()).toContainText('Globex consulting');
        await expect(newCards.nth(1)).toContainText('Acme training');
    });

    test('the board and column totals change as soon as a card moves', async ({
        page,
    }) => {
        await page.goto('/pipeline');

        // Before: New holds $42,000.00 of value (Acme training + Globex consulting);
        // Qualified holds $25,000.00 (Acme support renewal).
        await expect
            .poll(async () => (await columnTotals(page, 'new')).value)
            .toBe('$42,000.00 value');
        await expect
            .poll(async () => (await columnTotals(page, 'qualified')).value)
            .toBe('$25,000.00 value');
        const boardValueBefore = await page
            .locator('.pipeline-totals .total')
            .filter({ hasText: 'Board total value' })
            .locator('.total-value')
            .innerText();

        page.on('dialog', async (dialog) => {
            await dialog.accept('42');
        });
        await page
            .locator('.pipeline-card', { hasText: 'Acme training' })
            .dragTo(
                column(page, 'qualified').locator('.pipeline-column-deals'),
            );

        // Immediately — no refresh — the columns have swapped $12,000.00 of value,
        // and the board's expected revenue has changed with the probability.
        await expect
            .poll(async () => (await columnTotals(page, 'new')).value)
            .toBe('$30,000.00 value');
        await expect
            .poll(async () => (await columnTotals(page, 'qualified')).value)
            .toBe('$37,000.00 value');
        // Qualified expected revenue: $25,000.00 × 25% + $12,000.00 × 42% = $11,290.00.
        await expect
            .poll(async () => (await columnTotals(page, 'qualified')).expected)
            .toBe('$11,290.00 expected');
        const boardValueAfter = await page
            .locator('.pipeline-totals .total')
            .filter({ hasText: 'Board total value' })
            .locator('.total-value')
            .innerText();
        expect(boardValueAfter).toBe(boardValueBefore); // the same deals, just moved
    });

    test('a deal added in a column starts at that stage', async ({ page }) => {
        await page.goto('/pipeline');

        // Add a deal straight into the Negotiation column.
        await column(page, 'negotiation')
            .getByRole('button', { name: /Add a new deal/ })
            .click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('Add deal');
        // The form starts at the column's stage, with that stage's probability.
        await expect(dialog.locator('#deal-stage')).toHaveValue('negotiation');
        await expect(dialog.locator('#deal-probability')).toHaveValue('75');

        await dialog.locator('#deal-name').fill('Negotiated rollout');
        await dialog
            .locator('#deal-organization')
            .selectOption({ label: 'Globex' });
        await dialog.locator('#deal-value').fill('50000');
        await dialog.getByRole('button', { name: 'Save deal' }).click();

        // The new card is in the Negotiation column, at that stage.
        const card = cardIn(page, 'negotiation', 'Negotiated rollout');
        await expect(card).toBeVisible();
        await expect(card).toContainText('Negotiation');
        await expect(card).toContainText('75%');
        await expect(card).toHaveAttribute('data-stage', 'negotiation');

        // It is kept after a refresh.
        await page.reload();
        await expect(
            cardIn(page, 'negotiation', 'Negotiated rollout'),
        ).toBeVisible();
    });

    test('late deals stand out', async ({ page }) => {
        // A deal still open after its expected close date stands out…
        await page.goto('/deals');

        // The sample data already contains deals running late; the dashboard's
        // late-deal count starts from those, before the test adds its own.
        const seededDeals = (await (
            await page.request.get(`${API}/deals`)
        ).json()) as DealRow[];
        const seededLate = seededDeals.filter(
            (deal) =>
                OPEN_STAGES.has(deal.stage) &&
                deal.expected_close_date !== null &&
                deal.expected_close_date < dateString(),
        ).length;

        await page
            .getByRole('button', { name: 'Add deal', exact: true })
            .click();
        const dialog = page.getByRole('dialog');
        await dialog.locator('#deal-name').fill('Overdue project');
        await dialog
            .locator('#deal-organization')
            .selectOption({ label: 'Acme Corp' });
        await dialog.locator('#deal-value').fill('10000');
        await dialog.locator('#deal-stage').selectOption('new');
        await dialog.locator('#deal-expected-close').fill(dateString(-10));
        await dialog.getByRole('button', { name: 'Save deal' }).click();

        // …in the deals table…
        const row = page
            .locator('table tbody tr')
            .filter({ hasText: 'Overdue project' });
        await expect(row).toHaveClass(/row-late/);

        // …on its pipeline card…
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Pipeline' })
            .click();
        const card = cardIn(page, 'new', 'Overdue project');
        await expect(card).toHaveClass(/pipeline-card-late/);
        await expect(card.locator('.pipeline-card-late-flag')).toHaveText(
            'Late',
        );

        // …and on its detail page.
        await page.goto('/deals');
        await page.getByRole('link', { name: 'Overdue project' }).click();
        await expect(page.locator('.late-banner')).toContainText(
            'This deal is still open after its expected close date.',
        );

        // The dashboard counts it — plus the sample deals already running late.
        await page
            .locator('nav[aria-label="Main"]')
            .getByRole('link', { name: 'Dashboard' })
            .click();
        await expect(
            page
                .locator('.metric')
                .filter({ hasText: 'Deals running late' })
                .locator('.value'),
        ).toHaveText(String(seededLate + 1));
    });
});
