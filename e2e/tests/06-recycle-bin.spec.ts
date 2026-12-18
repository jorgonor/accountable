// Intent success criterion 7 (ticket suite 7): deleted records are soft-deleted
// and can be recovered from the recycle bin; deleting an organization cascades,
// and restoring the organization brings its family back.

import { test, expect } from '../helpers/fixtures';
import { FRONTEND_PORT } from '../helpers/app';

const API = `http://localhost:${FRONTEND_PORT}/api`;

function rows(page: import('@playwright/test').Page) {
    return page.locator('table tbody tr');
}

function dialog(page: import('@playwright/test').Page) {
    return page.getByRole('dialog');
}

async function apiGet<T>(
    page: import('@playwright/test').Page,
    path: string,
): Promise<T> {
    const response = await page.request.get(`${API}${path}`);
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as T;
}

// The recycle bin groups soft-deleted records by type; each item has Restore and
// Purge buttons and a confirmation dialog states what will happen.
function binItem(
    page: import('@playwright/test').Page,
    section: string,
    name: string,
) {
    return page
        .locator('.bin-section')
        .filter({
            has: page.getByRole('heading', { name: section, exact: true }),
        })
        .locator('.bin-item')
        .filter({ hasText: name });
}

test.describe('Recycle bin: restore (ticket suite 7)', () => {
    test('deleting an organization soft-deletes it and its family; restoring brings them all back', async ({
        page,
    }) => {
        await page.goto('/organizations');
        await page.getByRole('button', { name: 'Delete Globex' }).click();
        // Deleting asks first, and says what will happen to the linked records.
        await expect(dialog(page)).toContainText('2 contacts');
        await expect(dialog(page)).toContainText('4 deals');
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(1);

        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(2);
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(3);

        // The organization (and its soft-deleted family) wait in the recycle bin.
        await page.goto('/recycle-bin');
        await expect(binItem(page, 'Organizations', 'Globex')).toBeVisible();

        // Restoring the organization says what it will bring back…
        await binItem(page, 'Organizations', 'Globex')
            .getByRole('button', { name: 'Restore' })
            .click();
        await expect(dialog(page)).toContainText('Restoring “Globex”');
        await expect(dialog(page)).toContainText('2 contacts');
        await expect(dialog(page)).toContainText('4 deals');
        await dialog(page)
            .getByRole('button', { name: 'Restore', exact: true })
            .click();

        // …and everything is back.
        await expect(page.locator('.toast')).toContainText(
            'Restored “Globex”.',
        );
        await page.goto('/organizations');
        await expect(rows(page)).toHaveCount(2);
        await expect(rows(page).filter({ hasText: 'Globex' })).toHaveCount(1);
        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(4);
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(7);

        // The bin is empty again.
        await page.goto('/recycle-bin');
        await expect(page.locator('.empty-state')).toContainText(
            'The recycle bin is empty.',
        );
    });

    test('restoring a contact brings it back', async ({ page }) => {
        // Robin Park is the main contact of 2 active deals, so she cannot be
        // deleted until those deals are gone.
        await page.goto('/contacts');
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

        await page.goto('/recycle-bin');
        await expect(binItem(page, 'Contacts', 'Robin Park')).toBeVisible();
        await binItem(page, 'Contacts', 'Robin Park')
            .getByRole('button', { name: 'Restore' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Restore', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Restored “Robin Park”.',
        );
        await page.goto('/contacts');
        await expect(rows(page)).toHaveCount(4);
        await expect(rows(page).filter({ hasText: 'Robin Park' })).toHaveCount(
            1,
        );
    });

    test('restoring a deal brings it back', async ({ page }) => {
        await page.goto('/deals');
        await page.getByRole('button', { name: 'Delete Globex audit' }).click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(rows(page)).toHaveCount(6);

        await page.goto('/recycle-bin');
        await expect(binItem(page, 'Deals', 'Globex audit')).toBeVisible();
        await binItem(page, 'Deals', 'Globex audit')
            .getByRole('button', { name: 'Restore' })
            .click();
        await dialog(page)
            .getByRole('button', { name: 'Restore', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Restored “Globex audit”.',
        );
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(7);
        await expect(
            rows(page).filter({ hasText: 'Globex audit' }),
        ).toHaveCount(1);
    });

    test('deleting an activity removes it from the timeline; it is not in the recycle bin', async ({
        page,
    }) => {
        // Delete the activity logged with Dana Reed from her timeline.
        await page.goto('/contacts');
        await page.getByRole('link', { name: 'Dana Reed' }).click();
        await expect(page.locator('.timeline .timeline-item')).toHaveCount(1);
        await page
            .locator('.timeline .timeline-item')
            .first()
            .getByRole('button', { name: 'Delete' })
            .click();
        await expect(dialog(page)).toContainText('Delete activity?');
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(
            page
                .locator('.empty-state')
                .filter({ hasText: 'Nothing logged yet.' }),
        ).toBeVisible();

        // Activities do not appear in the recycle bin and cannot be restored
        // individually: they come back only when their contact or deal is restored.
        await page.goto('/recycle-bin');
        await expect(
            page.locator('.bin-section').filter({
                has: page.getByRole('heading', {
                    name: 'Activities',
                    exact: true,
                }),
            }),
        ).toHaveCount(0);
    });

    test('purging removes a record for good', async ({ page }) => {
        await page.goto('/deals');
        await page.getByRole('button', { name: 'Delete Globex audit' }).click();
        await dialog(page)
            .getByRole('button', { name: 'Delete', exact: true })
            .click();

        await page.goto('/recycle-bin');
        const audit = binItem(page, 'Deals', 'Globex audit');
        await expect(audit).toBeVisible();
        await audit.getByRole('button', { name: 'Purge' }).click();
        // Purging says it cannot be undone…
        await expect(dialog(page)).toContainText('cannot be undone');
        await dialog(page)
            .getByRole('button', { name: 'Purge', exact: true })
            .click();

        await expect(page.locator('.toast')).toContainText(
            'Purged “Globex audit”.',
        );
        // It is gone for good: not in the bin, and the API confirms it is not a
        // soft-delete that could be restored.
        await expect(page.locator('.bin-item')).toHaveCount(0);
        const deals = await apiGet<Array<unknown>>(page, '/deals');
        expect(deals).toHaveLength(6);
        await page.goto('/deals');
        await expect(rows(page)).toHaveCount(6);
        await expect(rows(page).filter({ hasText: 'Globex' })).toHaveCount(3);
    });
});
