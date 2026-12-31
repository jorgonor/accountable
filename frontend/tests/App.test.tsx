// App shell tests: sign-in gating, navigation, skip link, unknown routes.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import { getSession, signIn } from '../src/lib/auth';
import { cleanupMocks, mockFetch } from './helpers';

// The authenticated app's data: an empty dashboard, pipeline and records.
const emptyAppRoutes = {
    'GET /dashboard': {
        won_revenue_by_month: [],
        open_pipeline_expected_value_cents: 0,
        funnel_by_stage: {
            new: 0,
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
    'GET /pipeline': { columns: [] },
    'GET /organizations': [],
    'GET /contacts': [],
};

// Test mode: no Supabase settings, so signing in uses the test auth fallback
// (the Bearer token is the user's email), like the backend's test auth.
function useTestMode(): void {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
}

describe('App', () => {
    beforeEach(async () => {
        useTestMode();
        await signIn('test@accountable.local', 'password');
    });

    afterEach(() => {
        cleanup();
        cleanupMocks();
        window.history.pushState({}, '', '/');
    });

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
            'Exchange Rates',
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

describe('App sign-in', () => {
    afterEach(() => {
        cleanup();
        cleanupMocks();
        window.history.pushState({}, '', '/');
    });

    test('signed out, the app is the sign-in screen', () => {
        render(<App />);
        expect(
            screen.getByRole('heading', { level: 1, name: 'Sign in' }),
        ).toBeDefined();
        expect(screen.getByLabelText('Email')).toBeDefined();
        expect(screen.getByLabelText('Password')).toBeDefined();
        // The app shell (navigation, main content) is not rendered.
        expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    });

    test('signing in opens the app', async () => {
        useTestMode();
        mockFetch(emptyAppRoutes);
        render(<App />);
        fireEvent.change(screen.getByLabelText('Email'), {
            target: { value: 'Alice@Example.com' },
        });
        fireEvent.change(screen.getByLabelText('Password'), {
            target: { value: 'secret' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        await waitFor(() =>
            expect(
                screen.getByRole('heading', { level: 1, name: 'Dashboard' }),
            ).toBeDefined(),
        );
        // The session is the normalized email (test auth), and the app works.
        expect(getSession()).toEqual({
            token: 'alice@example.com',
            email: 'alice@example.com',
        });
        expect(screen.getByRole('navigation', { name: 'Main' })).toBeDefined();
    });

    test('validates the sign-in form before signing in', async () => {
        render(<App />);
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(await screen.findByText('Email is required.')).toBeDefined();
        fireEvent.change(screen.getByLabelText('Email'), {
            target: { value: 'not-an-email' },
        });
        fireEvent.change(screen.getByLabelText('Password'), {
            target: { value: 'secret' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(
            await screen.findByText('Enter a valid email address.'),
        ).toBeDefined();
        expect(getSession()).toBeNull();
    });

    test('a 401 from the backend returns to the sign-in screen', async () => {
        useTestMode();
        await signIn('test@accountable.local', 'password');
        mockFetch({
            ...emptyAppRoutes,
            'GET /dashboard': {
                status: 401,
                body: {
                    detail: {
                        error: 'Authentication required',
                        fix: 'Sign in to continue.',
                    },
                },
            },
        });
        render(<App />);
        await waitFor(() =>
            expect(
                screen.getByRole('heading', { level: 1, name: 'Sign in' }),
            ).toBeDefined(),
        );
        expect(getSession()).toBeNull();
    });

    test('signing out from the user menu clears the session and shows the sign-in screen', async () => {
        useTestMode();
        await signIn('test@accountable.local', 'password');
        mockFetch(emptyAppRoutes);
        render(<App />);
        await waitFor(() =>
            expect(
                screen.getByRole('heading', { level: 1, name: 'Dashboard' }),
            ).toBeDefined(),
        );
        expect(getSession()).toEqual({
            token: 'test@accountable.local',
            email: 'test@accountable.local',
        });

        // Sign out from the user menu under the initials.
        fireEvent.click(
            screen.getByRole('button', {
                name: /user menu for test@accountable\.local/i,
            }),
        );
        fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

        expect(getSession()).toBeNull();
        expect(localStorage.getItem('accountable-session')).toBeNull();
        expect(
            screen.getByRole('heading', { level: 1, name: 'Sign in' }),
        ).toBeDefined();
        // The app shell (navigation, main content) is not rendered.
        expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    });
});
