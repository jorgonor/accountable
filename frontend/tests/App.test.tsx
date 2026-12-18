// App shell tests: navigation, skip link, unknown routes.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import App from '../src/App';
import { cleanupMocks, mockFetch } from './helpers';

afterEach(() => {
    cleanup();
    cleanupMocks();
    window.history.pushState({}, '', '/');
});

describe('App', () => {
    test('renders the real dashboard on / with charts and metrics', async () => {
        mockFetch({
            'GET /dashboard': {
                won_revenue_by_month: [
                    { month: '2026-12', won_value_cents: 10000 },
                ],
                open_pipeline_expected_value_cents: 50000,
                funnel_by_stage: {
                    new: 10000,
                    qualified: 0,
                    proposal: 0,
                    negotiation: 0,
                    won: 0,
                    lost: 0,
                },
                recent_activities: [],
                upcoming_follow_ups: [],
                overdue_follow_ups: [],
            },
            'GET /deals': [],
            'GET /pipeline': {
                columns: [
                    {
                        stage: 'new',
                        deals: [
                            {
                                id: 1,
                                organization_id: 1,
                                contact_id: null,
                                name: 'Sample deal',
                                stage: 'new',
                                value_cents: 100000,
                                probability: 10,
                                expected_close_date: null,
                                actual_close_date: null,
                                position: 0,
                                created_at: '2026-01-01T00:00:00',
                                updated_at: '2026-01-01T00:00:00',
                                deleted_at: null,
                            },
                        ],
                    },
                ],
            },
            'GET /organizations': [],
            'GET /contacts': [],
        });

        render(<App />);
        expect(
            screen.getByRole('heading', { level: 1, name: 'Dashboard' }),
        ).toBeDefined();
        expect(screen.queryByText(/dashboard is not built yet/i)).toBeNull();
        // Dashboard charts render once data loads.
        await waitFor(() =>
            expect(screen.getByTestId('line-chart')).toBeDefined(),
        );
        await waitFor(() =>
            expect(screen.getByTestId('bar-chart')).toBeDefined(),
        );
        await waitFor(() =>
            expect(screen.getByTestId('pipeline-visual')).toBeDefined(),
        );
    });

    test('renders main navigation and a skip link', () => {
        render(<App />);
        const nav = screen.getByRole('navigation', { name: 'Main' });
        expect(nav).toBeDefined();
        for (const label of [
            'Dashboard',
            'Organizations',
            'Contacts',
            'Deals',
            'Pipeline',
            'Recycle bin',
        ]) {
            expect(screen.getByRole('link', { name: label })).toBeDefined();
        }
        expect(screen.getByText('Skip to main content')).toBeDefined();
        expect(screen.getByRole('main')).toBeDefined();
    });

    test('unknown routes show a not-found page', () => {
        window.history.pushState({}, '', '/does-not-exist');
        render(<App />);
        expect(
            screen.getByRole('heading', { level: 1, name: 'Page not found' }),
        ).toBeDefined();
    });
});
