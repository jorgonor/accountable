// Dashboard page tests (T5): charts, metrics, follow-ups, recompute on data
// change, and empty states.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DashboardPage } from '../src/pages/DashboardPage';
import { ToastProvider } from '../src/components/Toast';
import { cleanupMocks } from './helpers';
import type { Activity, Deal } from '../src/types';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

function deal(partial: Partial<Deal> & { id: number }): Deal {
    return {
        id: 0,
        organization_id: 1,
        contact_id: null,
        name: 'Deal',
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
        id: 0,
        contact_id: null,
        deal_id: null,
        type: 'note',
        description: 'Something happened.',
        happened_at: '2026-12-14T09:00:00',
        follow_up_date: null,
        done: false,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...partial,
    };
}

const orgs = [
    {
        id: 1,
        name: 'Acme Corp',
        website: null,
        industry: null,
        notes: null,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    },
    {
        id: 2,
        name: 'Globex',
        website: null,
        industry: null,
        notes: null,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    },
];

const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const tomorrowString = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayString = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

const dashboardData = {
    won_revenue_by_month: [{ month: '2026-12', won_value_cents: 4500000 }],
    open_pipeline_expected_value_cents: 13795000,
    funnel_by_stage: {
        new: 4200000,
        qualified: 2500000,
        proposal: 7500000,
        negotiation: 12000000,
        won: 4500000,
        lost: 800000,
    },
    recent_activities: [
        activity({
            id: 1,
            deal_id: 1,
            description: 'Moved from new to proposal',
            happened_at: '2026-12-14T10:00:00',
        }),
        activity({
            id: 2,
            contact_id: 1,
            type: 'call',
            description: 'Call with Dana Reed',
            happened_at: '2026-12-13T09:00:00',
        }),
    ],
    upcoming_follow_ups: [
        activity({
            id: 3,
            deal_id: 1,
            description: 'Send revised proposal',
            follow_up_date: tomorrowString,
            done: false,
        }),
    ],
    overdue_follow_ups: [
        activity({
            id: 4,
            contact_id: 2,
            type: 'email',
            description: 'Chase Sam Lee',
            follow_up_date: yesterdayString,
            done: false,
        }),
    ],
};

const dealsData = [
    deal({
        id: 1,
        organization_id: 1,
        contact_id: 1,
        name: 'Acme ERP rollout',
        stage: 'proposal',
        value_cents: 7500000,
        probability: 50,
    }),
    deal({
        id: 2,
        organization_id: 1,
        contact_id: 2,
        name: 'Acme support renewal',
        stage: 'qualified',
        value_cents: 2500000,
        probability: 25,
    }),
    deal({
        id: 3,
        organization_id: 1,
        contact_id: 1,
        name: 'Acme training',
        stage: 'new',
        value_cents: 1200000,
        probability: 10,
        expected_close_date: '2026-01-01',
    }),
    deal({
        id: 4,
        organization_id: 2,
        contact_id: 3,
        name: 'Globex line upgrade',
        stage: 'negotiation',
        value_cents: 12000000,
        probability: 75,
    }),
    deal({
        id: 5,
        organization_id: 2,
        contact_id: 3,
        name: 'Globex maintenance',
        stage: 'won',
        value_cents: 4500000,
        probability: 100,
        actual_close_date: '2026-12-10',
    }),
    deal({
        id: 6,
        organization_id: 2,
        contact_id: 4,
        name: 'Globex audit',
        stage: 'lost',
        value_cents: 800000,
        probability: 0,
    }),
    deal({
        id: 7,
        organization_id: 2,
        contact_id: 4,
        name: 'Globex consulting',
        stage: 'new',
        value_cents: 3000000,
        probability: 10,
    }),
];

const pipelineData = {
    columns: [
        { stage: 'new', deals: [dealsData[2], dealsData[6]] },
        { stage: 'qualified', deals: [dealsData[1]] },
        { stage: 'proposal', deals: [dealsData[0]] },
        { stage: 'negotiation', deals: [dealsData[3]] },
        { stage: 'won', deals: [dealsData[4]] },
        { stage: 'lost', deals: [dealsData[5]] },
    ],
};

function renderDashboard(routes: Record<string, unknown>) {
    const bodies: Record<string, unknown> = {
        'GET /dashboard': dashboardData,
        'GET /deals': dealsData,
        'GET /pipeline': pipelineData,
        'GET /organizations': orgs,
        'GET /contacts': [],
        'GET /exchange-rates': {
            rates: [
                { currency: 'USD', rate: 1 },
                { currency: 'EUR', rate: 0.92 },
                { currency: 'CHF', rate: null },
                { currency: 'GBP', rate: null },
            ],
        },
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
                status: 200,
                json: async () => body,
            } as unknown as Response;
        },
    );
    (fetchMock as { bodies: Record<string, unknown> }).bodies = bodies;
    vi.stubGlobal('fetch', fetchMock);
    render(
        <ToastProvider>
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route path="/" element={<DashboardPage />} />
                </Routes>
            </MemoryRouter>
        </ToastProvider>,
    );
    return fetchMock as { bodies: Record<string, unknown> } & ReturnType<
        typeof vi.fn
    >;
}

// Render and wait for the dashboard data to load before asserting.
async function renderDashboardReady(routes: Record<string, unknown>) {
    const fetchMock = renderDashboard(routes);
    // Open pipeline metric: 5 open deals (won and lost excluded), $262,000.00.
    await waitFor(() => expect(screen.getByText('$262,000.00')).toBeDefined());
    return fetchMock;
}

describe('DashboardPage', () => {
    test('renders headline metrics, line chart, bar chart and pipeline visual', async () => {
        await renderDashboardReady({});

        expect(
            screen.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeDefined();
        expect(screen.getByText('5 open deals')).toBeDefined();
        // Expected revenue: value × probability, won/lost excluded.
        expect(screen.getByText('$137,950.00')).toBeDefined();
        // Won this month (Globex maintenance closed 2026-12-10). $45,000.00 also
        // appears in the bar chart, so match on the unique delta instead.
        expect(screen.getByText('1 deal won this month')).toBeDefined();
        expect(screen.getAllByText(/\$45,000\.00/).length).toBeGreaterThan(0);
        // Follow-ups: 1 upcoming + 1 overdue.
        expect(screen.getByText('1 overdue, 1 upcoming')).toBeDefined();
        // Late deal: Acme training (expected 2026-01-01, in the past).
        expect(screen.getByText('open past expected close')).toBeDefined();

        // Charts.
        expect(screen.getByTestId('line-chart')).toBeDefined();
        expect(screen.getByTestId('bar-chart')).toBeDefined();
        expect(screen.getByTestId('pipeline-visual')).toBeDefined();

        // Funnel values appear on the bar chart (won stage is $45,000.00).
        expect(
            screen.getAllByText(/\$45,000\.00/).length,
        ).toBeGreaterThanOrEqual(2);

        // Pipeline columns and cards.
        expect(screen.getByTestId('pv-col-new')).toBeDefined();
        expect(screen.getByTestId('pv-col-won')).toBeDefined();
        expect(screen.getByTestId('pv-deal-1')).toBeDefined();
        expect(screen.getByTestId('pv-deal-5')).toBeDefined();

        // Recent activity includes the stage-change entry.
        expect(screen.getByText('Moved from new to proposal')).toBeDefined();
        expect(screen.getByText('Stage change')).toBeDefined();

        // Follow-ups: upcoming and overdue.
        expect(screen.getByText('Send revised proposal')).toBeDefined();
        expect(screen.getByText('Chase Sam Lee')).toBeDefined();
        expect(screen.getByText('Due tomorrow')).toBeDefined();
        // The overdue section renders its own "Overdue" heading plus the tag.
        expect(screen.getAllByText('Overdue').length).toBeGreaterThanOrEqual(2);
    });

    test('open pipeline expected revenue excludes won and lost deals', async () => {
        await renderDashboardReady({});

        // 5 open deals total $26,200,000: won ($45,000) and lost ($800) excluded.
        expect(screen.getByText('$262,000.00')).toBeDefined();
        // Expected revenue figure excludes won and lost.
        expect(screen.getByText('$137,950.00')).toBeDefined();
    });

    test('follow-ups show as upcoming or overdue and can be marked done', async () => {
        const fetchMock = await renderDashboardReady({
            'PATCH /activities/3': { ...activity({ id: 3 }), done: true },
        });

        expect(screen.getByText('Send revised proposal')).toBeDefined();
        expect(screen.getByText('Due tomorrow')).toBeDefined();

        await fireEvent.click(
            screen.getByRole('button', {
                name: 'Mark “Send revised proposal” done',
            }),
        );
        await waitFor(() => {
            const patched = fetchMock.mock.calls.some(
                (call) =>
                    String(call[0]).endsWith('/activities/3') &&
                    String(
                        (call[1] as { method?: string })?.method,
                    ).toUpperCase() === 'PATCH',
            );
            expect(patched).toBe(true);
        });
        await waitFor(() =>
            expect(
                screen.getByText(/marked “Send revised proposal” done/i),
            ).toBeDefined(),
        );
    });

    test('figures recompute when the data changes (refetch on focus)', async () => {
        const fetchMock = await renderDashboardReady({});

        expect(screen.getByText('$262,000.00')).toBeDefined();

        // Simulate data changing elsewhere (a deal marked won/lost).
        fetchMock.bodies['GET /dashboard'] = {
            ...dashboardData,
            open_pipeline_expected_value_cents: 5000000,
            won_revenue_by_month: [
                { month: '2026-12', won_value_cents: 9990000 },
            ],
        };
        fetchMock.bodies['GET /deals'] = [
            deal({
                id: 9,
                organization_id: 1,
                name: 'Only open deal',
                stage: 'new',
                value_cents: 9990000,
                probability: 10,
            }),
        ];

        fireEvent(window, new Event('focus'));
        await waitFor(() =>
            expect(
                screen.getAllByText(/\$99,900\.00/).length,
            ).toBeGreaterThanOrEqual(2),
        );
        expect(screen.getByText('1 open deal')).toBeDefined();
        await waitFor(() =>
            expect(
                screen.getAllByText(/\$50,000\.00/).length,
            ).toBeGreaterThanOrEqual(2),
        );
    });

    test('empty states render when there is no data', async () => {
        renderDashboard({
            'GET /dashboard': {
                ...dashboardData,
                won_revenue_by_month: [],
                open_pipeline_expected_value_cents: 0,
                recent_activities: [],
                upcoming_follow_ups: [],
                overdue_follow_ups: [],
            },
            'GET /deals': [],
            'GET /pipeline': { columns: [] },
        });

        await waitFor(() =>
            expect(screen.getByText(/no won revenue yet/i)).toBeDefined(),
        );
        expect(screen.getByText(/no recent activity/i)).toBeDefined();
        expect(screen.getByText(/no follow-ups due/i)).toBeDefined();
        expect(screen.getByText(/no deals in the pipeline/i)).toBeDefined();
        // Zero-value metrics still render without breaking (all three are $0.00).
        expect(screen.getAllByText(/\$0\.00/).length).toBeGreaterThanOrEqual(3);
    });
});

describe('Dashboard display currency', () => {
    test('selector offers only rated currencies and selection is requested in the URL', async () => {
        const fetchMock = await renderDashboardReady({});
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
        expect(Array.from(select.options).map((o) => o.value)).toContain('USD');
        fireEvent.change(select, { target: { value: 'EUR' } });
        await waitFor(() => {
            expect(
                fetchMock.mock.calls.some((c) =>
                    String(c[0]).includes('currency=EUR'),
                ),
            ).toBe(true);
        });
    });
});
