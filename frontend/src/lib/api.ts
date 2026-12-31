// Same-origin JSON client for the backend API.
//
// In development Vite proxies /api/* to the backend (see vite.config.ts).
// Every request carries the session's Bearer token (see lib/auth.ts), so the
// backend can identify the user and record attribution. A 401 means the
// session is missing, invalid or expired: the session is cleared, which shows
// the sign-in screen (App follows the session).
// Backend error responses carry { error, fix }; ApiError exposes both so the
// UI can show the problem and the fix/next step.

import type {
    Activity,
    ActivityInput,
    AuditEntryPage,
    Contact,
    ContactInput,
    ContactStatus,
    Currency,
    Deal,
    DealInput,
    DealStage,
    ExchangeRate,
    ExchangeRatePreviewEntry,
    Organization,
    OrganizationInput,
} from '../types';
import { getSession, signOut } from './auth';

export class ApiError extends Error {
    readonly status: number;
    readonly fix: string | null;

    constructor(message: string, status: number, fix: string | null = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.fix = fix;
    }
}

// Headers for an API request: JSON content type when there is a body, plus
// the session's Bearer token (the backend identifies the user from it and
// records attribution).
function requestHeaders(init?: RequestInit): Headers {
    const headers = new Headers(init?.headers);
    if (init?.body !== undefined && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    const session = getSession();
    if (session !== null && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${session.token}`);
    }
    return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`/api${path}`, {
            ...init,
            headers: requestHeaders(init),
        });
    } catch {
        throw new ApiError(
            'Cannot reach the backend.',
            0,
            'Make sure the app is running with `npm run dev`, then refresh the page.',
        );
    }

    if (response.status === 401) {
        // The session is missing, invalid or expired: forget it so the app
        // shows the sign-in screen. The error below still surfaces to the
        // caller (e.g. a form's error message) before the screen swaps.
        signOut();
    }

    if (!response.ok) {
        let message = `Request failed (${response.status})`;
        let fix: string | null = null;
        try {
            const body = (await response.json()) as { detail?: unknown };
            const detail = body?.detail;
            if (typeof detail === 'string') {
                message = detail;
            } else if (detail && typeof detail === 'object') {
                const record = detail as Record<string, unknown>;
                if (typeof record.error === 'string') message = record.error;
                if (typeof record.fix === 'string') fix = record.fix;
            }
        } catch {
            // Response body was not JSON; keep the default message.
        }
        throw new ApiError(message, response.status, fix);
    }

    if (response.status === 204) {
        return undefined as T;
    }
    return (await response.json()) as T;
}

export interface OrganizationDeleteResult {
    organization: Organization;
    contacts: Contact[];
    deals: Deal[];
    activities: Activity[];
}

export interface SingleRecordResult<T> {
    [key: string]: T;
}

export interface PipelineColumnPayload {
    stage: string;
    deals: Deal[];
    total_value_cents?: number;
}

export interface PipelinePayload {
    columns: PipelineColumnPayload[];
    currency?: Currency;
}

export interface ExchangeRatesPayload {
    rates: ExchangeRate[];
}

export interface ExchangeRatePreview {
    currencies: ExchangeRatePreviewEntry[];
}

export interface DashboardData {
    currency?: Currency;
    won_revenue_by_month: Array<{ month: string; won_value_cents: number }>;
    open_pipeline_expected_value_cents: number;
    funnel_by_stage: Record<DealStage, number>;
    recent_activities: Activity[];
    upcoming_follow_ups: Activity[];
    overdue_follow_ups: Activity[];
}

// Global search results (GET /api/search): full records per type. The backend
// matches case-insensitively, so the same query behaves alike on SQLite
// (tests) and Postgres (production).
export interface SearchResults {
    organizations: Organization[];
    contacts: Contact[];
    deals: Deal[];
}

export interface RecycleBin {
    organizations: Organization[];
    contacts: Contact[];
    deals: Deal[];
    activities: Activity[];
}

export const api = {
    organizations: {
        list: () => request<Organization[]>('/organizations'),
        get: (id: number) => request<Organization>(`/organizations/${id}`),
        create: (input: OrganizationInput) =>
            request<Organization>('/organizations', {
                method: 'POST',
                body: JSON.stringify(input),
            }),
        update: (id: number, input: Partial<OrganizationInput>) =>
            request<Organization>(`/organizations/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(input),
            }),
        remove: (id: number) =>
            request<OrganizationDeleteResult>(`/organizations/${id}`, {
                method: 'DELETE',
            }),
        revealBankDetails: (id: number) =>
            request<{ id: number; bank_details: string | null }>(
                `/organizations/${id}/bank-details`,
            ),
    },
    contacts: {
        list: (status?: ContactStatus) =>
            request<Contact[]>(
                status
                    ? `/contacts?status=${encodeURIComponent(status)}`
                    : '/contacts',
            ),
        get: (id: number) => request<Contact>(`/contacts/${id}`),
        create: (input: ContactInput) =>
            request<Contact>('/contacts', {
                method: 'POST',
                body: JSON.stringify(input),
            }),
        update: (id: number, input: Partial<ContactInput>) =>
            request<Contact>(`/contacts/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(input),
            }),
        remove: (id: number) =>
            request<SingleRecordResult<Contact>>(`/contacts/${id}`, {
                method: 'DELETE',
            }),
    },
    deals: {
        list: () => request<Deal[]>('/deals'),
        get: (id: number) => request<Deal>(`/deals/${id}`),
        create: (input: DealInput) =>
            request<Deal>('/deals', {
                method: 'POST',
                body: JSON.stringify(input),
            }),
        update: (id: number, input: Partial<DealInput>) =>
            request<Deal>(`/deals/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(input),
            }),
        remove: (id: number) =>
            request<SingleRecordResult<Deal>>(`/deals/${id}`, {
                method: 'DELETE',
            }),
    },
    activities: {
        list: (filter?: { contact_id?: number; deal_id?: number }) => {
            const params = new URLSearchParams();
            if (filter?.contact_id !== undefined)
                params.set('contact_id', String(filter.contact_id));
            if (filter?.deal_id !== undefined)
                params.set('deal_id', String(filter.deal_id));
            const query = params.toString();
            return request<Activity[]>(
                query ? `/activities?${query}` : '/activities',
            );
        },
        get: (id: number) => request<Activity>(`/activities/${id}`),
        create: (input: ActivityInput) =>
            request<Activity>('/activities', {
                method: 'POST',
                body: JSON.stringify(input),
            }),
        update: (id: number, input: Partial<ActivityInput>) =>
            request<Activity>(`/activities/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(input),
            }),
        remove: (id: number) =>
            request<SingleRecordResult<Activity>>(`/activities/${id}`, {
                method: 'DELETE',
            }),
    },
    search: {
        query: (q: string) =>
            request<SearchResults>(`/search?q=${encodeURIComponent(q)}`),
    },
    pipeline: {
        list: (currency?: Currency) =>
            request<PipelinePayload>(
                currency ? `/pipeline?currency=${currency}` : '/pipeline',
            ),
    },
    dashboard: {
        list: (currency?: Currency) =>
            request<DashboardData>(
                currency ? `/dashboard?currency=${currency}` : '/dashboard',
            ),
    },
    exchangeRates: {
        list: () => request<ExchangeRatesPayload>('/exchange-rates'),
        save: (currency: Currency, rate: number) =>
            request<ExchangeRatesPayload>(`/exchange-rates/${currency}`, {
                method: 'PUT',
                body: JSON.stringify({ rate }),
            }),
        previewImport: () =>
            request<ExchangeRatePreview>('/exchange-rates/preview-import', {
                method: 'POST',
                body: JSON.stringify({}),
            }),
        importRates: (rates: Partial<Record<Currency, number>>) =>
            request<ExchangeRatesPayload>('/exchange-rates/import', {
                method: 'POST',
                body: JSON.stringify({ rates }),
            }),
    },
    auditLog: {
        list: (opts: {
            entity_type?: string;
            entity_ref?: string;
            page?: number;
            per_page?: number;
        }) => {
            const params = new URLSearchParams();
            if (opts.entity_type) params.set('entity_type', opts.entity_type);
            if (opts.entity_ref !== undefined)
                params.set('entity_ref', String(opts.entity_ref));
            if (opts.page !== undefined) params.set('page', String(opts.page));
            if (opts.per_page !== undefined)
                params.set('per_page', String(opts.per_page));
            return request<AuditEntryPage>(`/audit-log?${params.toString()}`);
        },
        revealBankDetails: (id: number) =>
            request<{
                id: number;
                previous_value: string | null;
                new_value: string | null;
            }>(`/audit-log/${id}/bank-details`),
    },
    recycleBin: {
        list: () => request<RecycleBin>('/recycle-bin'),
        restore: (type: string, id: number) =>
            request<{ restored: string; id: number }>(
                `/recycle-bin/${type}/${id}/restore`,
                { method: 'POST' },
            ),
        purge: (type: string, id: number) =>
            request<{ purged: string; id: number }>(
                `/recycle-bin/${type}/${id}/purge`,
                { method: 'DELETE' },
            ),
    },
};

export function errorMessage(err: unknown): string {
    if (err instanceof ApiError) {
        return err.fix ? `${err.message} ${err.fix}` : err.message;
    }
    if (err instanceof Error) return err.message;
    return 'Something went wrong.';
}
