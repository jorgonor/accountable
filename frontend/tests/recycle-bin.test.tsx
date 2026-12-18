// Recycle bin page tests (T5): list, restore (incl. org cascade confirmation),
// purge, cancel, and empty state.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RecycleBinPage } from '../src/pages/RecycleBinPage';
import { ToastProvider } from '../src/components/Toast';
import { cleanupMocks } from './helpers';
import type { Contact, Deal, Organization } from '../src/types';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

function org(partial: Partial<Organization> & { id: number }): Organization {
    return {
        id: 0,
        name: 'Org',
        website: null,
        industry: null,
        notes: null,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: '2026-12-14T09:00:00',
        ...partial,
    };
}

function contact(partial: Partial<Contact> & { id: number }): Contact {
    return {
        id: 0,
        organization_id: 1,
        name: 'Contact',
        email: null,
        phone: null,
        job_title: null,
        status: 'lead',
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: '2026-12-14T09:00:00',
        ...partial,
    };
}

function deal(partial: Partial<Deal> & { id: number }): Deal {
    return {
        id: 0,
        organization_id: 1,
        contact_id: null,
        name: 'Deal',
        stage: 'new',
        value_cents: 100000,
        probability: 10,
        expected_close_date: null,
        actual_close_date: null,
        position: 0,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: '2026-12-14T09:00:00',
        ...partial,
    };
}

const binData = {
    organizations: [
        org({ id: 1, name: 'Acme Corp', deleted_at: '2026-12-14T09:00:00' }),
    ],
    contacts: [
        contact({
            id: 1,
            organization_id: 1,
            name: 'Dana Reed',
            deleted_at: '2026-12-14T09:00:00',
        }),
    ],
    deals: [
        deal({
            id: 1,
            organization_id: 1,
            name: 'Acme ERP rollout',
            deleted_at: '2026-12-14T09:00:00',
        }),
    ],
    // Activities do not appear in the recycle bin; they are restored with their
    // contact or deal.
};

function renderRecycleBin(routes: Record<string, unknown>) {
    const bodies: Record<string, unknown> = {
        'GET /recycle-bin': binData,
        ...routes,
    };
    const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const url =
                String(input)
                    .replace(/^https?:\/\/[^/]+/, '')
                    .replace(/^\/api/, '')
                    .split('?')[0] || '/';
            const method = String(init?.method ?? 'GET').toUpperCase();
            const key = `${method} ${url}`;
            const body = bodies[key];
            if (body === undefined) {
                return {
                    ok: false,
                    status: 404,
                    json: async () => ({ detail: { error: 'Not found' } }),
                } as unknown as Response;
            }
            return {
                ok: true,
                status: body === null ? 204 : 200,
                json: async () => body,
            } as unknown as Response;
        },
    );
    (fetchMock as { bodies: Record<string, unknown> }).bodies = bodies;
    vi.stubGlobal('fetch', fetchMock);
    render(
        <ToastProvider>
            <MemoryRouter initialEntries={['/recycle-bin']}>
                <Routes>
                    <Route path="/recycle-bin" element={<RecycleBinPage />} />
                </Routes>
            </MemoryRouter>
        </ToastProvider>,
    );
    return fetchMock as { bodies: Record<string, unknown> } & ReturnType<
        typeof vi.fn
    >;
}

// Render and wait for the bin data to load before asserting.
async function renderRecycleBinReady(routes: Record<string, unknown>) {
    const fetchMock = renderRecycleBin(routes);
    await waitFor(() => expect(screen.getByText('Acme Corp')).toBeDefined());
    return fetchMock;
}

describe('RecycleBinPage', () => {
    test('lists soft-deleted records grouped by type', async () => {
        await renderRecycleBinReady({});

        expect(
            screen.getByRole('heading', { level: 1, name: 'Recycle bin' }),
        ).toBeDefined();

        expect(screen.getByText('Dana Reed')).toBeDefined();
        expect(screen.getByText('Acme ERP rollout')).toBeDefined();

        // Activities do not appear in the recycle bin.
        expect(screen.queryByText('Intro call with Dana Reed')).toBeNull();

        // Each record shows when it was deleted.
        expect(screen.getAllByText(/^Deleted /).length).toBeGreaterThan(0);

        // Restore and purge actions per record (organization, contact, deal).
        expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(
            3,
        );
        expect(screen.getAllByRole('button', { name: 'Purge' })).toHaveLength(
            3,
        );
    });

    test('restoring a contact issues the restore request and confirms', async () => {
        const fetchMock = await renderRecycleBinReady({
            'POST /recycle-bin/contacts/1/restore': {
                restored: 'contacts',
                id: 1,
            },
        });

        // The contact is the second record in the bin (after the organization).
        const restoreButtons = screen.getAllByRole('button', {
            name: 'Restore',
        });
        await fireEvent.click(restoreButtons[1]);
        const dialog = await screen.findByRole('dialog');
        expect(
            within(dialog).getByText(/brings this contact back/i),
        ).toBeDefined();

        await fireEvent.click(
            within(dialog).getByRole('button', { name: 'Restore' }),
        );
        await waitFor(() => {
            const restored = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]).endsWith('/contacts/1/restore') &&
                    String(
                        (call[1] as { method?: string })?.method,
                    ).toUpperCase() === 'POST',
            );
            expect(restored).toBe(true);
        });
        await waitFor(() =>
            expect(screen.getByText(/restored “Dana Reed”/i)).toBeDefined(),
        );
    });

    test('cancel aborts the restore without calling the API', async () => {
        await renderRecycleBinReady({
            'POST /recycle-bin/contacts/1/restore': {
                restored: 'contacts',
                id: 1,
            },
        });

        const restoreButtons = screen.getAllByRole('button', {
            name: 'Restore',
        });
        await fireEvent.click(restoreButtons[1]);
        const dialog = await screen.findByRole('dialog');
        await fireEvent.click(
            within(dialog).getByRole('button', { name: 'Cancel' }),
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        const calls = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>)
            .mock.calls as Array<[string, RequestInit | undefined]>;
        expect(
            calls.some((c) => String(c[0]).endsWith('/contacts/1/restore')),
        ).toBe(false);
    });

    test('restoring an organization states the linked-record impact', async () => {
        const fetchMock = await renderRecycleBinReady({
            'POST /recycle-bin/organizations/1/restore': {
                restored: 'organizations',
                id: 1,
            },
        });

        // The organization is the first record in the bin.
        const orgRow = screen.getByText('Acme Corp').closest('li');
        await fireEvent.click(
            within(orgRow!).getByRole('button', { name: 'Restore' }),
        );
        const dialog = await screen.findByRole('dialog');
        // Linked: 1 contact and 1 deal (activities are restored with the
        // organization but are not listed in the bin).
        expect(
            within(dialog).getByText(/also restoring 1 contact and 1 deal/i),
        ).toBeDefined();

        await fireEvent.click(
            within(dialog).getByRole('button', { name: 'Restore' }),
        );
        await waitFor(() => {
            const restored = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]).endsWith('/organizations/1/restore') &&
                    String(
                        (call[1] as { method?: string })?.method,
                    ).toUpperCase() === 'POST',
            );
            expect(restored).toBe(true);
        });
    });

    test('organization purge confirmation states the linked-record impact', async () => {
        const fetchMock = await renderRecycleBinReady({
            'DELETE /recycle-bin/organizations/1/purge': {
                purged: 'organizations',
                id: 1,
            },
        });

        // The organization is the first record in the bin.
        const orgRow = screen.getByText('Acme Corp').closest('li');
        await fireEvent.click(
            within(orgRow!).getByRole('button', { name: 'Purge' }),
        );
        const dialog = await screen.findByRole('dialog');
        expect(
            within(dialog).getByText(/Permanently delete “Acme Corp”/i),
        ).toBeDefined();
        expect(
            within(dialog).getByText(
                /permanently removes its contacts, deals and their activities/i,
            ),
        ).toBeDefined();
        expect(within(dialog).getByText(/cannot be undone/i)).toBeDefined();

        await fireEvent.click(
            within(dialog).getByRole('button', { name: 'Purge' }),
        );
        await waitFor(() => {
            const purged = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]).endsWith('/organizations/1/purge') &&
                    String(
                        (call[1] as { method?: string })?.method,
                    ).toUpperCase() === 'DELETE',
            );
            expect(purged).toBe(true);
        });
        await waitFor(() =>
            expect(screen.getByText(/purged “Acme Corp”/i)).toBeDefined(),
        );
    });

    test('purging a record hard-removes it after confirmation', async () => {
        const fetchMock = await renderRecycleBinReady({
            'DELETE /recycle-bin/deals/1/purge': { purged: 'deals', id: 1 },
        });

        const dealRow = screen.getByText('Acme ERP rollout').closest('li');
        await fireEvent.click(
            within(dealRow!).getByRole('button', { name: 'Purge' }),
        );
        const dialog = await screen.findByRole('dialog');
        expect(
            within(dialog).getByText(/Permanently delete “Acme ERP rollout”/i),
        ).toBeDefined();
        expect(within(dialog).getByText(/cannot be undone/i)).toBeDefined();

        await fireEvent.click(
            within(dialog).getByRole('button', { name: 'Purge' }),
        );
        await waitFor(() => {
            const purged = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]).endsWith('/deals/1/purge') &&
                    String(
                        (call[1] as { method?: string })?.method,
                    ).toUpperCase() === 'DELETE',
            );
            expect(purged).toBe(true);
        });
        await waitFor(() =>
            expect(
                screen.getByText(/purged “Acme ERP rollout”/i),
            ).toBeDefined(),
        );
    });

    test('empty state when the bin is empty', async () => {
        renderRecycleBin({
            'GET /recycle-bin': {
                organizations: [],
                contacts: [],
                deals: [],
                activities: [],
            },
        });

        expect(
            await screen.findByText(/the recycle bin is empty/i),
        ).toBeDefined();
        expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
    });
});
