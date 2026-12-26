// Sign-in and session tests: test-auth mode, Supabase mode, sign-out and
// session persistence.

import { afterEach, describe, expect, test, vi } from 'vitest';
import {
    getSession,
    isSupabaseConfigured,
    signIn,
    signOut,
} from '../src/lib/auth';
import { cleanupMocks } from './helpers';

afterEach(cleanupMocks);

// Puts the auth module in test mode (no Supabase settings), like the backend
// does when Supabase is not configured: the Bearer token is the user's email.
function useTestMode(): void {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
}

function useSupabaseMode(): void {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'publishable-key');
}

describe('test-mode sign-in', () => {
    test('signs in and remembers the session', async () => {
        useTestMode();
        expect(isSupabaseConfigured()).toBe(false);
        const session = await signIn('Alice@Example.com', 'any password');
        expect(session).toEqual({
            token: 'alice@example.com',
            email: 'alice@example.com',
        });
        expect(getSession()).toEqual(session);
        // The session survives a reload: it is stored in localStorage.
        expect(localStorage.getItem('accountable-session')).toBe(
            JSON.stringify(session),
        );
    });

    test('signing out clears the session', async () => {
        useTestMode();
        await signIn('alice@example.com', 'any password');
        expect(getSession()).not.toBeNull();
        signOut();
        expect(getSession()).toBeNull();
        expect(localStorage.getItem('accountable-session')).toBeNull();
    });

    test('rejects an empty email', async () => {
        useTestMode();
        await expect(signIn('  ', 'any password')).rejects.toThrow(
            'Email is required.',
        );
        expect(getSession()).toBeNull();
    });
});

describe('Supabase-mode sign-in', () => {
    test('signs in through Supabase Auth and stores the access token', async () => {
        useSupabaseMode();
        expect(isSupabaseConfigured()).toBe(true);
        const fetchMock = vi.fn(async () => {
            return {
                ok: true,
                status: 200,
                json: async () => ({ access_token: 'supabase-access-token' }),
            } as unknown as Response;
        });
        vi.stubGlobal('fetch', fetchMock);

        const session = await signIn('alice@example.com', 'real password');
        expect(session).toEqual({
            token: 'supabase-access-token',
            email: 'alice@example.com',
        });
        expect(getSession()).toEqual(session);

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe(
            'https://example.supabase.co/auth/v1/token?grant_type=password',
        );
        expect(init.method).toBe('POST');
        const headers = new Headers(init.headers);
        expect(headers.get('apikey')).toBe('publishable-key');
        expect(JSON.parse(String(init.body))).toEqual({
            email: 'alice@example.com',
            password: 'real password',
        });
    });

    test('surfaces the error message from Supabase', async () => {
        useSupabaseMode();
        vi.stubGlobal(
            'fetch',
            async () =>
                ({
                    ok: false,
                    status: 400,
                    json: async () => ({
                        code: 400,
                        error_code: 'invalid_credentials',
                        msg: 'Invalid login credentials',
                    }),
                }) as unknown as Response,
        );
        await expect(
            signIn('alice@example.com', 'wrong password'),
        ).rejects.toThrow('Invalid login credentials');
        expect(getSession()).toBeNull();
    });

    test('falls back to a generic message without a body detail', async () => {
        useSupabaseMode();
        vi.stubGlobal(
            'fetch',
            async () =>
                ({
                    ok: false,
                    status: 400,
                    json: async () => ({}),
                }) as unknown as Response,
        );
        await expect(
            signIn('alice@example.com', 'wrong password'),
        ).rejects.toThrow('Invalid email or password.');
    });
});
