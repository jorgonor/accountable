// Multi-currency, exchange rates and audit (payments-multi-currency plan).
// The backend provider is stubbed via env in helpers/app.ts
// (ACCOUNTABLE_EXCHANGE_RATE_STUB=success by default; set to throttled to
// exercise the error state instead of the preview flow).

import { test, expect, type Page } from '../helpers/fixtures';

function dialog(page: Page) {
    return page.getByRole('dialog');
}

async function setRateManually(page: Page, currency: string, value: string) {
    await page.goto('/exchange-rates');
    await page.fill(`#rate-${currency}`, value);
    await page.getByRole('button', { name: `Save ${currency}` }).click();
    await expect(page.locator('.form-success')).toContainText(
        `Saved the ${currency} rate.`,
    );
}

async function createOrganization(
    page: Page,
    name: string,
    opts: { eur?: boolean; bank?: string; address?: string } = {},
) {
    await page.goto('/organizations');
    await page
        .getByRole('button', { name: 'Add organization', exact: true })
        .click();
    await page.fill('#org-name', name);
    if (opts.address) await page.fill('#org-business-address', opts.address);
    if (opts.bank) await page.fill('#org-bank-details', opts.bank);
    if (opts.eur) await page.getByLabel('EUR', { exact: true }).check();
    await page.getByRole('button', { name: 'Save organization' }).click();
    await expect(page.locator('.toast')).toContainText(`Added ${name}.`);
}

async function createDeal(
    page: Page,
    name: string,
    orgName: string,
    currency: string,
    value: string,
) {
    await page.goto('/deals');
    await page.getByRole('button', { name: 'Add deal', exact: true }).click();
    await page.fill('#deal-name', name);
    await page.locator('#deal-organization').selectOption({ label: orgName });
    await page.locator('#deal-currency').selectOption(currency);
    await page.fill('#deal-value', value);
    await page.getByRole('button', { name: 'Save deal' }).click();
    await expect(page.locator('.toast')).toContainText(`Added ${name}.`);
}

test.describe('Multi-currency deals and exchange rates', () => {
    test('manual rate, non-USD deal, dashboard/pipeline display switch, cards keep original', async ({
        page,
    }) => {
        await setRateManually(page, 'EUR', '0.92');
        await createOrganization(page, 'EuroCo', {
            eur: true,
            address: '9 Euro Street',
            bank: 'IBANDE9999SECRET1234',
        });

        // Organizations table: currency chips, full address, masked bank only.
        const euroCoRow = page
            .locator('table tbody tr')
            .filter({ hasText: 'EuroCo' });
        await expect(euroCoRow.locator('.currency-chip')).toHaveText([
            'USD',
            'EUR',
        ]);
        await expect(
            page.locator('table tbody tr').filter({ hasText: 'EuroCo' }),
        ).toContainText('9 Euro Street');
        await expect(
            page.locator('table tbody tr').filter({ hasText: 'EuroCo' }),
        ).toContainText('•••• 1234');
        await expect(page.getByRole('button', { name: 'Show' })).toHaveCount(0);
        await expect(page.locator('body')).not.toContainText('SECRET1234');

        // Deal form dropdown offers only allowed-and-rated: EUR yes, GBP/CHF no.
        await page.goto('/deals');
        await page
            .getByRole('button', { name: 'Add deal', exact: true })
            .click();
        await page
            .locator('#deal-organization')
            .selectOption({ label: 'EuroCo' });
        const options = await page
            .locator('#deal-currency option')
            .allTextContents();
        expect(options).toContain('EUR');
        expect(options).not.toContain('GBP');
        expect(options).not.toContain('CHF');
        await dialogClose(page);
        await createDeal(page, 'Euro deal one', 'EuroCo', 'EUR', '10000');
        await expect(
            page.locator('table tbody tr').filter({ hasText: 'Euro deal one' }),
        ).toContainText('€10,000.00');

        // Dashboard display switch (EUR rated, in the URL).
        await page.goto('/');
        await page.getByLabel('Display currency').selectOption('EUR');
        await expect(page).toHaveURL(/currency=EUR/);
        await expect(page.locator('.dashboard-page')).toContainText('€');

        // Pipeline: totals in EUR, card value still the original €10,000.00.
        await page.goto('/pipeline');
        await page.getByLabel('Display currency').selectOption('EUR');
        await expect(page).toHaveURL(/currency=EUR/);
        await expect(
            page
                .getByTestId('deal-card-1')
                .or(
                    page
                        .locator('.pipeline-card')
                        .filter({ hasText: 'Euro deal one' }),
                )
                .first(),
        ).toContainText('€10,000.00');
    });

    test('import preview against the stubbed provider, per-currency confirm, history shows who', async ({
        page,
    }) => {
        test.skip(
            process.env.ACCOUNTABLE_EXCHANGE_RATE_STUB === 'throttled',
            'Throttled stub exercises the error state, not the preview flow (see backend unit tests).',
        );
        await page.goto('/exchange-rates');
        await expect(
            page.getByRole('link', { name: /Exchange Rate API/ }),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Preview Import' }).click();
        await expect(
            page.locator('table').filter({ hasText: 'Fetched' }),
        ).toContainText('EUR');
        await page.getByLabel('Import EUR').check();
        await page.getByRole('button', { name: 'Confirm Import' }).click();
        await expect(page.locator('.form-success')).toContainText(
            'Imported the selected rates.',
        );
        // History table (below current rates) shows who last updated EUR.
        await expect(page.locator('.audit-history-table')).toContainText(
            'e2e@accountable.local',
        );
        await expect(page.locator('.audit-history-table')).toContainText('EUR');
        await expect(page.locator('.audit-history-table')).toContainText(
            '0.92',
        );
    });

    test('audit expand and masked bank reveal; pre-reveal payloads contain no full bank value', async ({
        page,
    }) => {
        const fullBank = 'IBANSECRET9876';
        const payloads: string[] = [];
        let revealed = false;
        page.on('response', async (response) => {
            const url = response.url();
            if (
                !revealed &&
                (url.includes('/api/organizations') ||
                    url.includes('/api/audit-log'))
            ) {
                try {
                    payloads.push(await response.text());
                } catch {
                    // ignore non-text responses
                }
            }
        });

        await createOrganization(page, 'AuditCo', {
            bank: fullBank,
            address: '42 Audit Lane',
        });
        await page
            .locator('table tbody tr')
            .filter({ hasText: 'AuditCo' })
            .getByRole('link', { name: 'AuditCo' })
            .click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'AuditCo' }),
        ).toBeVisible();
        await expect(page.locator('body')).not.toContainText(fullBank);
        await expect(page.locator('body')).not.toContainText('IBANSECRET9876');

        // Expand a bank audit entry: masked first, Show reveals the full value.
        const bankRow = page
            .getByRole('button', {
                name: /organization · bank_details|bank_details/,
            })
            .first();
        await bankRow.click();
        await expect(page.locator('body')).toContainText('•••• 9876');
        await page.getByRole('button', { name: 'Show' }).first().click();
        revealed = true;
        await expect(page.locator('body')).toContainText(fullBank);

        for (const payload of payloads) {
            expect(payload).not.toContain(fullBank);
        }
    });

    test('unlinking a currency used by a soft-deleted deal is blocked until purge', async ({
        page,
    }) => {
        await setRateManually(page, 'EUR', '0.92');
        await createOrganization(page, 'PurgeCo', { eur: true });
        await createDeal(page, 'Purge euro deal', 'PurgeCo', 'EUR', '5000');

        // Soft-delete the deal.
        await page
            .getByRole('button', { name: 'Delete Purge euro deal' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(page.getByText('Deleted Purge euro deal.')).toBeVisible();

        // Unlink EUR is refused (deal exists in the recycle bin).
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit PurgeCo' }).click();
        await page.getByLabel('EUR', { exact: true }).uncheck();
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(dialog(page)).toContainText('Purge those EUR deals');
        await page.keyboard.press('Escape');

        // Purge the deal from the recycle bin, then unlink succeeds.
        await page.goto('/recycle-bin');
        const item = page
            .locator('.bin-item')
            .filter({ hasText: 'Purge euro deal' });
        await item.getByRole('button', { name: 'Purge' }).click();
        await dialog(page)
            .getByRole('button', { name: 'Purge', exact: true })
            .click();
        await expect(page.locator('.toast')).toContainText(
            'Purged “Purge euro deal”.',
        );

        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Edit PurgeCo' }).click();
        await page.getByLabel('EUR', { exact: true }).uncheck();
        await page.getByRole('button', { name: 'Save organization' }).click();
        await expect(page.locator('.toast')).toContainText('Saved PurgeCo.');
    });
});

async function dialogClose(page: Page) {
    await page.keyboard.press('Escape');
}
