// Shared test helpers: a fetch mock that mimics the backend's JSON API.

import { vi } from 'vitest';
import { signOut } from '../src/lib/auth';

export type RouteResponse = { status?: number; body?: unknown } | unknown;

interface RouteEntry {
    status: number;
    body: unknown;
}

function normalize(entry: RouteResponse): RouteEntry {
    if (entry && typeof entry === 'object' && 'body' in (entry as object)) {
        const record = entry as { status?: number; body?: unknown };
        return { status: record.status ?? 200, body: record.body };
    }
    return { status: 200, body: entry };
}

// Routes are keyed "METHOD /path" (the /api prefix is stripped, matching how
// the app calls the backend). Unknown routes 404 like FastAPI would.
export function mockFetch(routes: Record<string, RouteResponse>) {
    const normalized: Record<string, RouteEntry> = {};
    for (const [key, value] of Object.entries(routes)) {
        normalized[key] = normalize(value);
    }

    const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            const path =
                url
                    .replace(/^https?:\/\/[^/]+/, '')
                    .replace(/^\/api/, '')
                    .split('?')[0] || '/';
            const method = (init?.method ?? 'GET').toUpperCase();
            const key = `${method} ${path}`;
            const entry = normalized[key];
            if (!entry) {
                return makeResponse({
                    status: 404,
                    body: {
                        detail: {
                            error: 'Not found',
                            fix: 'Check the request and try again.',
                        },
                    },
                });
            }
            return makeResponse(entry);
        },
    );

    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

function makeResponse(entry: RouteEntry): Response {
    return {
        ok: entry.status >= 200 && entry.status < 300,
        status: entry.status,
        json: async () => entry.body,
    } as unknown as Response;
}

export function cleanupMocks() {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    // Test isolation: no session or other stored state leaks between tests.
    localStorage.clear();
    signOut();
}
