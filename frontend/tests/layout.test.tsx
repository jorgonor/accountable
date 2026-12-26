// Top bar tests: global search with instant navigation to organizations,
// contacts and deals, and the user initials menu (theme options + sign out).

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Layout } from '../src/components/layout/Layout';
import { getSession, signIn } from '../src/lib/auth';
import { cleanupMocks, mockFetch } from './helpers';

function renderLayout() {
    return render(
        <MemoryRouter initialEntries={['/']}>
            <Layout>
                <Routes>
                    <Route path="/" element={<p>Home page</p>} />
                    <Route
                        path="/organizations/:id"
                        element={<p>Organization page</p>}
                    />
                    <Route path="/contacts/:id" element={<p>Contact page</p>} />
                    <Route path="/deals/:id" element={<p>Deal page</p>} />
                </Routes>
            </Layout>
        </MemoryRouter>,
    );
}

function useTestMode(): void {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
}

const searchResults = {
    organizations: [{ id: 11, name: 'Acme Corp' }],
    contacts: [{ id: 22, name: 'Alice Acme', email: 'alice@acme.example' }],
    deals: [{ id: 33, name: 'Acme expansion' }],
};

describe('global search', () => {
    beforeEach(async () => {
        useTestMode();
        await signIn('alice.smith@example.com', 'password');
    });

    afterEach(() => {
        cleanup();
        cleanupMocks();
        delete document.documentElement.dataset.theme;
    });

    test('finds organizations, contacts and deals as you type', async () => {
        mockFetch({ 'GET /search': searchResults });
        renderLayout();

        // Uppercase input: matching is case-insensitive on the backend, and
        // the input sends the query as typed.
        fireEvent.change(screen.getByLabelText('Global search'), {
            target: { value: 'ACME' },
        });

        expect(
            await screen.findByRole('link', { name: 'Acme Corp' }),
        ).toBeDefined();
        expect(screen.getByRole('link', { name: /Alice Acme/ })).toBeDefined();
        expect(
            screen.getByRole('link', { name: 'Acme expansion' }),
        ).toBeDefined();
        // Grouped by record type (scoped to the results dropdown: the main
        // navigation carries the same labels).
        const results = document.getElementById('global-search-results');
        expect(results).not.toBeNull();
        expect(within(results!).getByText('Organizations')).toBeDefined();
        expect(within(results!).getByText('Contacts')).toBeDefined();
        expect(within(results!).getByText('Deals')).toBeDefined();
    });

    test('a result navigates straight to that record', async () => {
        mockFetch({ 'GET /search': searchResults });
        renderLayout();

        fireEvent.change(screen.getByLabelText('Global search'), {
            target: { value: 'acme' },
        });
        fireEvent.click(
            await screen.findByRole('link', { name: 'Acme expansion' }),
        );

        expect(await screen.findByText('Deal page')).toBeDefined();
    });

    test('shows no-results copy instead of an empty dropdown', async () => {
        mockFetch({
            'GET /search': { organizations: [], contacts: [], deals: [] },
        });
        renderLayout();

        fireEvent.change(screen.getByLabelText('Global search'), {
            target: { value: 'nothing' },
        });

        expect(
            await screen.findByText('No results for “nothing”'),
        ).toBeDefined();
    });

    test('an empty query never calls the search endpoint', async () => {
        const fetchMock = mockFetch({ 'GET /search': searchResults });
        renderLayout();

        fireEvent.change(screen.getByLabelText('Global search'), {
            target: { value: '   ' },
        });

        await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
        expect(document.getElementById('global-search-results')).toBeNull();
    });
});

describe('user menu', () => {
    beforeEach(async () => {
        useTestMode();
        await signIn('alice.smith@example.com', 'password');
    });

    afterEach(() => {
        cleanup();
        cleanupMocks();
        delete document.documentElement.dataset.theme;
    });

    test('the initials button opens a menu with the email, theme options and sign out', () => {
        renderLayout();

        // Initials from alice.smith@ are AS; the menu starts closed.
        const trigger = screen.getByRole('button', {
            name: /user menu for alice\.smith@example\.com/i,
        });
        expect(trigger.textContent).toContain('AS');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('menu')).toBeNull();

        fireEvent.click(trigger);

        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByText('alice.smith@example.com')).toBeDefined();
        for (const label of ['Light', 'Dark', 'System']) {
            expect(
                screen.getByRole('menuitemradio', { name: label }),
            ).toBeDefined();
        }
        expect(
            screen.getByRole('menuitem', { name: 'Sign out' }),
        ).toBeDefined();
    });

    test('choosing Light, Dark or System applies and persists the theme', () => {
        renderLayout();
        fireEvent.click(screen.getByRole('button', { name: /user menu/i }));

        const dark = screen.getByRole('menuitemradio', { name: 'Dark' });
        expect(dark.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(dark);
        expect(dark.getAttribute('aria-checked')).toBe('true');
        expect(document.documentElement.dataset.theme).toBe('dark');
        expect(localStorage.getItem('accountable-theme')).toBe('dark');

        const system = screen.getByRole('menuitemradio', { name: 'System' });
        fireEvent.click(system);
        expect(system.getAttribute('aria-checked')).toBe('true');
        expect(localStorage.getItem('accountable-theme')).toBe('system');

        const light = screen.getByRole('menuitemradio', { name: 'Light' });
        fireEvent.click(light);
        expect(light.getAttribute('aria-checked')).toBe('true');
        expect(document.documentElement.dataset.theme).toBe('light');
        expect(localStorage.getItem('accountable-theme')).toBe('light');
    });

    test('Escape closes the menu', async () => {
        renderLayout();
        fireEvent.click(screen.getByRole('button', { name: /user menu/i }));
        expect(screen.getByRole('menu')).toBeDefined();

        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    });

    test('signing out from the menu clears the session', async () => {
        renderLayout();
        expect(getSession()).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /user menu/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

        expect(getSession()).toBeNull();
        expect(localStorage.getItem('accountable-session')).toBeNull();
    });
});
