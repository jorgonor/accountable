// Record form tests: validation, labels on controls, money conversion,
// and the stage-change probability semantics.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { OrganizationForm } from '../src/components/forms/OrganizationForm';
import { ContactForm } from '../src/components/forms/ContactForm';
import { DealForm } from '../src/components/forms/DealForm';
import { ActivityForm } from '../src/components/forms/ActivityForm';
import { cleanupMocks, mockFetch } from './helpers';
import type { Organization } from '../src/types';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

const organizations: Organization[] = [
    {
        id: 1,
        name: 'Acme Corp',
        website: null,
        industry: null,
        notes: null,
        business_address: null,
        bank_details: null,
        currencies: ['USD'],
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    },
];

describe('OrganizationForm', () => {
    test('requires a name', async () => {
        mockFetch({ 'POST /organizations': organizations[0] });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        expect(await screen.findByText('Name is required.')).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });

    test('saves a new organization', async () => {
        const fetchMock = mockFetch({
            'POST /organizations': {
                ...organizations[0],
                id: 2,
                name: 'Globex',
            },
        });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Globex' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(String(fetchMock.mock.calls[0][0])).toBe('/api/organizations');
        expect(
            JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))
                .name,
        ).toBe('Globex');
    });
});

describe('ContactForm', () => {
    test('requires an organization', async () => {
        mockFetch({ 'POST /contacts': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <ContactForm
                open
                contact={null}
                organizations={organizations}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Dana Reed' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save contact' }));
        expect(
            await screen.findByText(
                'Choose the organization this contact belongs to.',
            ),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});

describe('DealForm', () => {
    test('changing the stage sets the probability to the stage default', () => {
        mockFetch({});
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={vi.fn()}
            />,
        );
        const stage = screen.getByLabelText('Stage') as HTMLSelectElement;
        const probability = screen.getByLabelText(
            'Probability of close',
        ) as HTMLInputElement;
        expect(probability.value).toBe('10'); // new
        fireEvent.change(stage, { target: { value: 'proposal' } });
        expect(probability.value).toBe('50');
        fireEvent.change(stage, { target: { value: 'negotiation' } });
        expect(probability.value).toBe('75');
        fireEvent.change(stage, { target: { value: 'won' } });
        expect(probability.value).toBe('100');
    });

    test('converts dollars to cents on save', async () => {
        const fetchMock = mockFetch({ 'POST /deals': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'New deal' },
        });
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        fireEvent.change(screen.getByLabelText('Value (USD)'), {
            target: { value: '1234.56' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        const postCall = fetchMock.mock.calls.find(
            (c) => String(c[0]) === '/api/deals',
        )!;
        const body = JSON.parse(String((postCall[1] as RequestInit).body));
        expect(body.value_cents).toBe(123456);
    });

    test('rejects a negative value', async () => {
        mockFetch({});
        const onSaved = vi.fn();
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'New deal' },
        });
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        fireEvent.change(screen.getByLabelText('Value (USD)'), {
            target: { value: '-5' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
        expect(
            await screen.findByText('Value must be a positive amount in USD.'),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});

describe('ActivityForm', () => {
    test('requires a description', async () => {
        mockFetch({ 'POST /activities': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <ActivityForm
                open
                activity={null}
                contactId={1}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Save activity' }));
        expect(
            await screen.findByText('Description is required.'),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});

describe('OrganizationForm currencies and bank fields', () => {
    test('unticking every currency is refused client-side', async () => {
        mockFetch({ 'POST /organizations': organizations[0] });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.click(screen.getByLabelText('USD'));
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'X' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        expect(
            await screen.findByText('Tick at least one currency.'),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });

    test('edit form loads the bank value via the reveal call and shows server unlink refusal verbatim', async () => {
        const existing = {
            ...organizations[0],
            currencies: ['USD', 'EUR'] as const,
            bank_details: '•••• 9999',
        };
        mockFetch({
            'GET /organizations/1/bank-details': {
                id: 1,
                bank_details: 'IBAN FULL 9999',
            },
            'PATCH /organizations/1': {
                status: 409,
                body: {
                    detail: {
                        error: 'Cannot unlink EUR from this organization: deals in EUR still exist.',
                        fix: 'Purge those EUR deals from the recycle bin first, or keep EUR ticked.',
                    },
                },
            },
        });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={existing as never}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        const bank = (await screen.findByLabelText(
            'Bank details',
        )) as HTMLTextAreaElement;
        await waitFor(() => expect(bank.value).toBe('IBAN FULL 9999'));
        fireEvent.click(screen.getByLabelText('EUR'));
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        expect(await screen.findByText(/Purge those EUR deals/)).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });

    test('address and bank textareas are present and saved', async () => {
        const fetchMock = mockFetch({
            'POST /organizations': { ...organizations[0], id: 5 },
        });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'NewCo' },
        });
        fireEvent.change(screen.getByLabelText('Business address'), {
            target: { value: '1 Main St' },
        });
        fireEvent.change(screen.getByLabelText('Bank details'), {
            target: { value: 'IBAN123' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        const call = fetchMock.mock.calls.find(
            (c) => String(c[0]) === '/api/organizations',
        )!;
        const body = JSON.parse(String((call[1] as RequestInit).body));
        expect(body.business_address).toBe('1 Main St');
        expect(body.bank_details).toBe('IBAN123');
        expect(body.currencies).toEqual(['USD']);
    });
});

describe('DealForm currency dropdown', () => {
    const orgEur = { ...organizations[0], currencies: ['USD', 'EUR'] as const };

    test('offers only allowed-and-rated currencies', async () => {
        mockFetch({
            'GET /exchange-rates': {
                rates: [
                    { currency: 'USD', rate: 1 },
                    { currency: 'EUR', rate: 0.92 },
                    { currency: 'GBP', rate: null },
                ],
            },
        });
        render(
            <DealForm
                open
                deal={null}
                organizations={[orgEur as never]}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={vi.fn()}
            />,
        );
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        const select = (await screen.findByLabelText(
            'Currency',
        )) as HTMLSelectElement;
        await waitFor(() =>
            expect(Array.from(select.options).map((o) => o.value)).toContain(
                'EUR',
            ),
        );
        expect(Array.from(select.options).map((o) => o.value)).not.toContain(
            'GBP',
        );
        expect(Array.from(select.options).map((o) => o.value)).not.toContain(
            'CHF',
        );
    });

    test('helper text names the fix when the intersection is empty', async () => {
        const orgOnlyEur = {
            ...organizations[0],
            currencies: ['EUR'] as const,
        };
        mockFetch({
            'GET /exchange-rates': {
                rates: [
                    { currency: 'USD', rate: 1 },
                    { currency: 'EUR', rate: null },
                ],
            },
        });
        render(
            <DealForm
                open
                deal={null}
                organizations={[orgOnlyEur as never]}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={vi.fn()}
            />,
        );
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        expect(await screen.findByText(/Exchange Rates page/)).toBeDefined();
    });
});
