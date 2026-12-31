// Page-level tests: organizations CRUD flow with delete confirmation,
// contact status filter reflected in the URL, late-deal highlight, and the
// contact timeline merging stage-change entries.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { OrganizationsPage } from '../src/pages/OrganizationsPage';
import { ContactsPage } from '../src/pages/ContactsPage';
import { OrganizationDetailPage } from '../src/pages/OrganizationDetailPage';
import { DealDetailPage } from '../src/pages/DealDetailPage';
import { DealsPage } from '../src/pages/DealsPage';
import { ContactDetailPage } from '../src/pages/ContactDetailPage';
import { cleanupMocks, mockFetch } from './helpers';
import type { Activity, Contact, Deal, Organization } from '../src/types';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

function LocationProbe() {
    const location = useLocation();
    return (
        <div data-testid="location">{`${location.pathname}${location.search}`}</div>
    );
}

function org(id: number, name: string): Organization {
    return {
        id,
        name,
        website: null,
        industry: null,
        notes: null,
        business_address: null,
        bank_details: null,
        currencies: ['USD'],
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    };
}

function contact(
    id: number,
    organizationId: number,
    status: Contact['status'],
): Contact {
    return {
        id,
        organization_id: organizationId,
        name: `Contact ${id}`,
        email: null,
        phone: null,
        job_title: null,
        status,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    };
}

function deal(partial: Partial<Deal> & { id: number }): Deal {
    return {
        organization_id: 1,
        contact_id: null,
        name: `Deal ${partial.id}`,
        stage: 'new',
        currency: 'USD',
        value_cents: 100000,
        probability: 10,
        expected_close_date: null,
        actual_close_date: null,
        position: 0,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...partial,
    };
}

function activity(partial: Partial<Activity> & { id: number }): Activity {
    return {
        contact_id: null,
        deal_id: null,
        type: 'note',
        description: 'Something happened.',
        happened_at: '2026-01-01T00:00:00',
        follow_up_date: null,
        done: false,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...partial,
    };
}

describe('OrganizationsPage', () => {
    test('lists organizations, searches, and deletes with a linked-record impact message', async () => {
        const fetchMock = mockFetch({
            'GET /organizations': [org(1, 'Acme Corp'), org(2, 'Globex')],
            'GET /contacts': [contact(1, 1, 'customer'), contact(2, 1, 'lead')],
            'GET /deals': [deal({ id: 1, organization_id: 1 })],
            'DELETE /organizations/1': {},
        });

        render(
            <MemoryRouter initialEntries={['/organizations']}>
                <LocationProbe />
                <Routes>
                    <Route
                        path="/organizations"
                        element={<OrganizationsPage />}
                    />
                </Routes>
            </MemoryRouter>,
        );

        // Rows render.
        expect(await screen.findByText('Acme Corp')).toBeDefined();
        expect(screen.getByText('Globex')).toBeDefined();

        // Search filters the table and reflects in the URL.
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search organizations' }),
            {
                target: { value: 'globex' },
            },
        );
        await waitFor(() => expect(screen.queryByText('Acme Corp')).toBeNull());
        expect(screen.getByText('Globex')).toBeDefined();
        expect(screen.getByTestId('location').textContent).toBe(
            '/organizations?q=globex',
        );

        // Delete asks first and states the linked-record impact.
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search organizations' }),
            {
                target: { value: '' },
            },
        );
        await waitFor(() =>
            expect(screen.getByText('Acme Corp')).toBeDefined(),
        );
        fireEvent.click(
            screen.getByRole('button', { name: 'Delete Acme Corp' }),
        );
        const dialog = await screen.findByRole('dialog');
        expect(
            within(dialog).getByText(/also deletes 2 contacts and 1 deal/),
        ).toBeDefined();

        // Confirming issues the DELETE.
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await waitFor(() => {
            const deleted = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]) === '/api/organizations/1' &&
                    (call[1] as RequestInit | undefined)?.method === 'DELETE',
            );
            expect(deleted).toBe(true);
        });
    });
});

describe('ContactsPage', () => {
    test('status filter chips query the backend and update the URL', async () => {
        const fetchMock = mockFetch({
            'GET /contacts': [contact(1, 1, 'lead'), contact(2, 1, 'customer')],
            'GET /organizations': [org(1, 'Acme Corp')],
        });

        render(
            <MemoryRouter initialEntries={['/contacts']}>
                <LocationProbe />
                <Routes>
                    <Route path="/contacts" element={<ContactsPage />} />
                </Routes>
            </MemoryRouter>,
        );

        expect(await screen.findByText('Contact 1')).toBeDefined();

        // Click the Lead filter.
        fireEvent.click(screen.getByRole('button', { name: 'Lead' }));
        await waitFor(() => {
            expect(screen.getByTestId('location').textContent).toBe(
                '/contacts?status=lead',
            );
        });
        await waitFor(() => {
            const called = fetchMock.mock.calls.some((call) =>
                String(call[0]).includes('status=lead'),
            );
            expect(called).toBe(true);
        });

        // Clearing the filter removes the parameter.
        fireEvent.click(screen.getByRole('button', { name: 'All' }));
        await waitFor(() => {
            expect(screen.getByTestId('location').textContent).toBe(
                '/contacts',
            );
        });
    });
});

describe('DealsPage', () => {
    test('highlights deals still open after their expected close date', async () => {
        mockFetch({
            'GET /deals': [
                deal({
                    id: 1,
                    name: 'Late open deal',
                    expected_close_date: '2000-01-01',
                }),
                deal({
                    id: 2,
                    name: 'Future open deal',
                    expected_close_date: '2999-12-31',
                }),
                deal({
                    id: 3,
                    name: 'Closed late deal',
                    stage: 'won',
                    expected_close_date: '2000-01-01',
                }),
            ],
            'GET /organizations': [org(1, 'Acme Corp')],
            'GET /contacts': [],
        });

        render(
            <MemoryRouter initialEntries={['/deals']}>
                <Routes>
                    <Route path="/deals" element={<DealsPage />} />
                </Routes>
            </MemoryRouter>,
        );

        const lateRow = (await screen.findByText('Late open deal')).closest(
            'tr',
        );
        expect(lateRow?.className).toContain('row-late');

        const futureRow = screen.getByText('Future open deal').closest('tr');
        expect(futureRow?.className ?? '').not.toContain('row-late');

        // A won deal is not "late" even past its expected close date.
        const closedRow = screen.getByText('Closed late deal').closest('tr');
        expect(closedRow?.className ?? '').not.toContain('row-late');
    });
});

describe('ContactDetailPage', () => {
    test('timeline shows the contact’s activities and stage-change entries, newest first', async () => {
        mockFetch({
            'GET /contacts/1': contact(1, 1, 'customer'),
            'GET /organizations': [org(1, 'Acme Corp')],
            'GET /deals': [
                deal({ id: 10, contact_id: 1 }),
                deal({ id: 11, contact_id: 2 }),
            ],
            'GET /activities': [
                activity({
                    id: 1,
                    contact_id: 1,
                    description: 'Intro call with Dana.',
                    happened_at: '2026-01-01T09:00:00',
                }),
                activity({
                    id: 2,
                    contact_id: 2,
                    description: 'Unrelated contact note.',
                    happened_at: '2026-03-01T09:00:00',
                }),
                activity({
                    id: 3,
                    deal_id: 10,
                    description: 'Moved from new to proposal',
                    happened_at: '2026-02-01T09:00:00',
                }),
                activity({
                    id: 4,
                    deal_id: 11,
                    description: 'Moved from new to won',
                    happened_at: '2026-04-01T09:00:00',
                }),
                activity({
                    id: 5,
                    deal_id: 10,
                    contact_id: null,
                    description: 'Deal note, not a stage change.',
                    happened_at: '2026-05-01T09:00:00',
                }),
            ],
        });

        render(
            <MemoryRouter initialEntries={['/contacts/1']}>
                <Routes>
                    <Route
                        path="/contacts/:id"
                        element={<ContactDetailPage />}
                    />
                </Routes>
            </MemoryRouter>,
        );

        const items = await screen.findAllByRole('listitem');
        expect(items).toHaveLength(2);
        const descriptions = items.map((item) => item.textContent ?? '');
        // Newest first: the Feb stage change, then the Jan call.
        expect(descriptions[0]).toContain('Moved from new to proposal');
        expect(descriptions[1]).toContain('Intro call with Dana.');
        expect(descriptions.join(' ')).not.toContain('Unrelated contact note.');
        expect(descriptions.join(' ')).not.toContain('Moved from new to won');
    });
});

describe('organization multi-currency display and audit', () => {
    test('table shows currencies, full address, masked bank with no Show control', async () => {
        mockFetch({
            'GET /organizations': [
                {
                    ...org(1, 'Acme Corp'),
                    currencies: ['USD', 'EUR'],
                    business_address: '1 Main Street',
                    bank_details: '•••• 9999',
                },
            ],
            'GET /contacts': [],
            'GET /deals': [],
        });
        render(
            <MemoryRouter initialEntries={['/organizations']}>
                <Routes>
                    <Route
                        path="/organizations"
                        element={<OrganizationsPage />}
                    />
                </Routes>
            </MemoryRouter>,
        );
        expect(await screen.findByText('USD')).toBeDefined();
        expect(screen.getByText('EUR')).toBeDefined();
        expect(screen.getByText('1 Main Street')).toBeDefined();
        expect(screen.getByText('•••• 9999')).toBeDefined();
        expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
    });

    test('detail Show reveals via second call; audit expands prev to new with bank masked until Show', async () => {
        const auditEntries = [
            {
                id: 11,
                entity_type: 'organization',
                entity_ref: '1',
                action: 'edit',
                field: 'bank_details',
                previous_value: '•••• 1111',
                new_value: '•••• 9999',
                actor_id: 1,
                actor_email: 'alice@example.com',
                created_at: '2026-01-02T10:00:00',
            },
            {
                id: 10,
                entity_type: 'organization',
                entity_ref: '1',
                action: 'edit',
                field: 'name',
                previous_value: 'Acme',
                new_value: 'Acme2',
                actor_id: 1,
                actor_email: 'alice@example.com',
                created_at: '2026-01-01T10:00:00',
            },
        ];
        mockFetch({
            'GET /organizations/1': {
                ...org(1, 'Acme2'),
                currencies: ['USD'],
                business_address: '1 Main Street',
                bank_details: '•••• 9999',
            },
            'GET /contacts': [],
            'GET /deals': [],
            'GET /audit-log': {
                entries: auditEntries,
                total: 2,
                page: 1,
                per_page: 100,
            },
            'GET /organizations/1/bank-details': {
                id: 1,
                bank_details: 'IBAN FULL 9999',
            },
            'GET /audit-log/11/bank-details': {
                id: 11,
                previous_value: 'IBAN OLD 1111',
                new_value: 'IBAN FULL 9999',
            },
        });
        render(
            <MemoryRouter initialEntries={['/organizations/1']}>
                <Routes>
                    <Route
                        path="/organizations/:id"
                        element={<OrganizationDetailPage />}
                    />
                </Routes>
            </MemoryRouter>,
        );
        // Detail bank masked first.
        expect(await screen.findByText(/•••• 9999/)).toBeDefined();
        expect(screen.queryByText('IBAN FULL 9999')).toBeNull();
        fireEvent.click(screen.getAllByRole('button', { name: 'Show' })[0]);
        expect(
            (await screen.findAllByText(/IBAN FULL 9999/)).length,
        ).toBeGreaterThan(0);

        // Audit: expand the name entry.
        const nameRow = screen.getByRole('button', {
            name: /organization 1 · name/,
        });
        fireEvent.click(nameRow);
        expect(await screen.findByText('Acme → Acme2')).toBeDefined();

        // Audit bank entry masked until its Show.
        const bankRow = screen.getByRole('button', {
            name: /organization 1 · bank_details/,
        });
        fireEvent.click(bankRow);
        expect(await screen.findByText(/•••• 1111 → •••• 9999/)).toBeDefined();
        const shows = screen.getAllByRole('button', { name: 'Show' });
        fireEvent.click(shows[shows.length - 1]);
        await waitFor(() =>
            expect(screen.getAllByText(/IBAN OLD 1111/).length).toBeGreaterThan(
                0,
            ),
        );
    });

    test('deal detail shows audit section and value in original currency', async () => {
        mockFetch({
            'GET /deals/7': {
                ...deal({
                    id: 7,
                    organization_id: 1,
                    currency: 'EUR',
                    value_cents: 12345,
                    name: 'Euro deal',
                }),
            },
            'GET /organizations': [org(1, 'Acme Corp')],
            'GET /contacts': [],
            'GET /activities': [],
            'GET /audit-log': {
                entries: [
                    {
                        id: 21,
                        entity_type: 'deal',
                        entity_ref: '7',
                        action: 'edit',
                        field: 'stage',
                        previous_value: 'new',
                        new_value: 'won',
                        actor_id: 1,
                        actor_email: 'bob@example.com',
                        created_at: '2026-01-03T10:00:00',
                    },
                ],
                total: 1,
                page: 1,
                per_page: 100,
            },
        });
        render(
            <MemoryRouter initialEntries={['/deals/7']}>
                <Routes>
                    <Route path="/deals/:id" element={<DealDetailPage />} />
                </Routes>
            </MemoryRouter>,
        );
        expect(await screen.findByText(/€123\.45|123,45/)).toBeDefined();
        const row = await screen.findByRole('button', {
            name: /deal 7 · stage/,
        });
        fireEvent.click(row);
        expect(await screen.findByText('new → won')).toBeDefined();
    });
});
