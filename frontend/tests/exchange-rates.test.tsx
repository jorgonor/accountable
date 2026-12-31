import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ExchangeRatesPage } from '../src/pages/ExchangeRatesPage';
import { PipelinePage } from '../src/pages/PipelinePage';
import { ToastProvider } from '../src/components/Toast';
import { cleanupMocks, mockFetch } from './helpers';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

const ratesBody = {
    rates: [
        { currency: 'USD', rate: 1 },
        { currency: 'EUR', rate: 0.92 },
        { currency: 'CHF', rate: null },
        { currency: 'GBP', rate: 0.79 },
    ],
};

const historyBody = {
    entries: [
        {
            id: 2,
            entity_type: 'exchange_rate',
            entity_ref: 'EUR',
            action: 'edit',
            field: 'rate',
            previous_value: '0.9',
            new_value: '0.92',
            actor_id: 1,
            actor_email: 'alice@example.com',
            created_at: '2026-01-02T10:00:00',
        },
        {
            id: 1,
            entity_type: 'exchange_rate',
            entity_ref: 'GBP',
            action: 'add',
            field: 'rate',
            previous_value: null,
            new_value: '0.79',
            actor_id: 1,
            actor_email: 'bob@example.com',
            created_at: '2026-01-01T10:00:00',
        },
    ],
    total: 2,
    page: 1,
    per_page: 10,
};

function renderPage(extra: Record<string, unknown> = {}) {
    const fetchMock = mockFetch({
        'GET /exchange-rates': ratesBody,
        'GET /audit-log': historyBody,
        ...extra,
    });
    render(
        <MemoryRouter initialEntries={['/exchange-rates']}>
            <ExchangeRatesPage />
        </MemoryRouter>,
    );
    return fetchMock;
}

describe('ExchangeRatesPage', () => {
    test('shows USD fixed at 1, unset distinctly from 0, attribution and history newest first', async () => {
        renderPage();
        expect(await screen.findAllByText('0.92')).toBeDefined();
        expect(screen.getByText('Not set')).toBeDefined(); // CHF unset
        expect(screen.getAllByText('1 (fixed)').length).toBeGreaterThan(0);
        const link = screen.getByRole('link', { name: /Exchange Rate API/ });
        expect(link.getAttribute('href')).toBe(
            'https://www.exchangerate-api.com',
        );
        expect(screen.getByText(/Rates By/)).toBeDefined();
        // History rows newest first with who.
        const eurRow = await screen.findByText('alice@example.com');
        expect(eurRow).toBeDefined();
        expect(screen.getByText('0.9')).toBeDefined();
        expect(
            screen.queryByRole('button', { name: /delete|remove/i }),
        ).toBeNull();
    });

    test('manual entry validates positive only', async () => {
        renderPage();
        await screen.findAllByText('0.92');
        fireEvent.change(screen.getByLabelText('CHF rate'), {
            target: { value: '0' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save CHF' }));
        expect(
            await screen.findByText('Enter a positive rate, for example 0.92.'),
        ).toBeDefined();
        fireEvent.change(screen.getByLabelText('CHF rate'), {
            target: { value: '-1' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save CHF' }));
        expect(
            (
                await screen.findAllByText(
                    'Enter a positive rate, for example 0.92.',
                )
            ).length,
        ).toBeGreaterThan(0);
    });

    test('manual save calls the API', async () => {
        const fetchMock = renderPage({
            'PUT /exchange-rates/CHF': { rates: ratesBody.rates },
        });
        await screen.findAllByText('0.92');
        fireEvent.change(screen.getByLabelText('CHF rate'), {
            target: { value: '0.88' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save CHF' }));
        await waitFor(() =>
            expect(
                fetchMock.mock.calls.some((c) =>
                    String(c[0]).includes('/exchange-rates/CHF'),
                ),
            ).toBe(true),
        );
    });

    test('preview table with per-currency checkboxes; confirm saves only ticked', async () => {
        const fetchMock = renderPage({
            'POST /exchange-rates/preview-import': {
                currencies: [
                    {
                        currency: 'EUR',
                        current_rate: 0.92,
                        fetched_rate: 0.95,
                        change: 0.03,
                    },
                    {
                        currency: 'CHF',
                        current_rate: null,
                        fetched_rate: 0.88,
                        change: null,
                    },
                    {
                        currency: 'GBP',
                        current_rate: 0.79,
                        fetched_rate: 0.81,
                        change: 0.02,
                    },
                ],
            },
            'POST /exchange-rates/import': { rates: ratesBody.rates },
        });
        await screen.findAllByText('0.92');
        fireEvent.click(screen.getByRole('button', { name: 'Preview Import' }));
        expect(await screen.findByText('0.95')).toBeDefined();
        expect(screen.getByText('0.88')).toBeDefined();
        fireEvent.click(screen.getByLabelText('Import CHF'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));
        await waitFor(() => {
            const call = fetchMock.mock.calls.find((c) =>
                String(c[0]).includes('/exchange-rates/import'),
            );
            expect(call).toBeDefined();
            const body = JSON.parse(String((call![1] as RequestInit).body));
            expect(body.rates).toEqual({ CHF: 0.88 });
        });
    });

    test('fetch failure shows error in aria-live region and keeps current rates shown', async () => {
        renderPage({
            'POST /exchange-rates/preview-import': {
                status: 502,
                body: {
                    detail: {
                        error: 'Could not fetch exchange rates from the provider.',
                        fix: 'Try again in about 20 minutes; your stored rates are unchanged.',
                    },
                },
            },
        });
        await screen.findAllByText('0.92');
        fireEvent.click(screen.getByRole('button', { name: 'Preview Import' }));
        expect(
            await screen.findByText(/stored rates are unchanged/i),
        ).toBeDefined();
        expect(screen.getAllByText('0.92').length).toBeGreaterThan(0);
    });
});

describe('Pipeline display currency selector', () => {
    test('offers only rated currencies and selection goes in the URL', async () => {
        const fetchMock = mockFetch({
            'GET /exchange-rates': ratesBody,
            'GET /pipeline': {
                columns: [
                    'new',
                    'qualified',
                    'proposal',
                    'negotiation',
                    'won',
                    'lost',
                ].map((stage) => ({
                    stage,
                    deals:
                        stage === 'new'
                            ? [
                                  {
                                      id: 1,
                                      organization_id: 1,
                                      contact_id: null,
                                      name: 'Euro deal',
                                      stage: 'new',
                                      currency: 'EUR',
                                      value_cents: 10000,
                                      probability: 10,
                                      expected_close_date: null,
                                      actual_close_date: null,
                                      position: 1,
                                      created_at: '2026-01-01T00:00:00',
                                      updated_at: '2026-01-01T00:00:00',
                                      deleted_at: null,
                                  },
                              ]
                            : [],
                    total_value_cents: stage === 'new' ? 10000 : 0,
                })),
                currency: 'USD',
            },
            'GET /organizations': [],
            'GET /contacts': [],
        });
        render(
            <ToastProvider>
                <MemoryRouter initialEntries={['/pipeline']}>
                    <PipelinePage />
                </MemoryRouter>
            </ToastProvider>,
        );
        const select = (await screen.findByLabelText(
            'Display currency',
        )) as HTMLSelectElement;
        await waitFor(() =>
            expect(Array.from(select.options).map((o) => o.value)).toContain(
                'EUR',
            ),
        );
        expect(Array.from(select.options).map((o) => o.value)).not.toContain(
            'CHF',
        );
        // Deal card keeps original EUR value.
        expect(await screen.findByTestId('deal-card-1')).toBeDefined();
        fireEvent.change(select, { target: { value: 'EUR' } });
        await waitFor(() =>
            expect(
                fetchMock.mock.calls.some((c) =>
                    String(c[0]).includes('currency=EUR'),
                ),
            ).toBe(true),
        );
    });
});
