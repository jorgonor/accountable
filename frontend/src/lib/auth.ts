// Sign-in state and session management, mirroring the backend (backend/auth.py).
//
// Two modes, chosen by configuration:
// - Supabase mode: with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
//   set, signing in goes through Supabase Auth (email + password) and the
//   returned access token is the Bearer token the API client attaches.
// - Test mode: without those settings the session token is simply the
//   user's email, which only a test-mode backend (`ACCOUNTABLE_ENV=test`)
//   accepts via its test auth fallback. Tests and offline development use
//   this mode; they never touch Supabase. A configured production backend
//   refuses such tokens — test auth is never a fallback for a backend that
//   is missing its Supabase settings.
//
// The session lives in localStorage (key accountable-session) and survives
// reloads. App follows it through useSession(): signed out it shows the sign
// in screen, signed in it shows the app.

import { useSyncExternalStore } from 'react';

export interface Session {
    token: string;
    email: string;
}

const STORAGE_KEY = 'accountable-session';

let current: Session | null = readStoredSession();
const listeners = new Set<() => void>();

function readStoredSession(): Session | null {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return null;
        const parsed = JSON.parse(stored) as Partial<Session> | null;
        if (parsed && typeof parsed.token === 'string' && parsed.token !== '') {
            return { token: parsed.token, email: parsed.email ?? parsed.token };
        }
    } catch {
        // Storage unavailable or the saved session is corrupt: signed out.
    }
    return null;
}

function persist(session: Session | null): void {
    current = session;
    try {
        if (session === null) {
            localStorage.removeItem(STORAGE_KEY);
        } else {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        }
    } catch {
        // Storage unavailable (e.g. private mode): the in-memory session
        // still works for this page load.
    }
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function getSession(): Session | null {
    return current;
}

// React binding: re-renders the component whenever the session changes
// (sign-in, sign-out, or a 401 clearing the session).
export function useSession(): Session | null {
    return useSyncExternalStore(subscribe, getSession, getSession);
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function isSupabaseConfigured(): boolean {
    return Boolean(
        import.meta.env.VITE_SUPABASE_URL &&
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    );
}

// Signs in and remembers the session. In Supabase mode the password goes to
// Supabase Auth; in test mode any password works, because a test-mode
// backend's test auth fallback takes the user from the Bearer token (tests
// never use real credentials and never touch Supabase).
export async function signIn(
    email: string,
    password: string,
): Promise<Session> {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === '') {
        throw new Error('Email is required.');
    }
    const session = isSupabaseConfigured()
        ? await signInWithSupabase(normalizedEmail, password)
        : { token: normalizedEmail, email: normalizedEmail };
    persist(session);
    return session;
}

export function signOut(): void {
    persist(null);
}

async function signInWithSupabase(
    email: string,
    password: string,
): Promise<Session> {
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
    let response: Response;
    try {
        // Supabase Auth (GoTrue) password grant; the publishable key is the
        // apikey. The access token it returns is what the API verifies.
        response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: key },
            body: JSON.stringify({ email, password }),
        });
    } catch {
        throw new Error(
            'Cannot reach Supabase. Check the connection and try again.',
        );
    }
    if (!response.ok) {
        throw new Error(await supabaseSignInError(response));
    }
    const data = (await response.json()) as { access_token?: unknown };
    if (typeof data.access_token !== 'string' || data.access_token === '') {
        throw new Error('Supabase did not return an access token.');
    }
    return { token: data.access_token, email };
}

async function supabaseSignInError(response: Response): Promise<string> {
    let message: string | null = null;
    try {
        const body = (await response.json()) as Record<string, unknown>;
        const candidate =
            body.msg ?? body.error_description ?? body.message ?? body.error;
        if (typeof candidate === 'string' && candidate !== '') {
            message = candidate;
        }
    } catch {
        // The body was not JSON; fall back to the status-based message.
    }
    if (response.status === 400 && message === null) {
        return 'Invalid email or password.';
    }
    return message ?? `Sign-in failed (${response.status}).`;
}
