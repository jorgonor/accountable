// Shared TypeScript types matching the backend model (backend/models.py).

export type ContactStatus = 'lead' | 'qualified' | 'customer';

export type DealStage =
    'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export type ActivityType = 'note' | 'call' | 'email';

export type Currency = 'USD' | 'EUR' | 'CHF' | 'GBP';

export interface ExchangeRate {
    currency: Currency;
    rate: number | null;
}

export interface ExchangeRatePreviewEntry {
    currency: Currency;
    current_rate: number | null;
    fetched_rate: number;
    change: number | null;
}

export interface AuditEntry {
    id: number;
    entity_type: string;
    entity_ref: string;
    action: 'add' | 'edit' | 'remove' | string;
    field: string;
    previous_value: string | null;
    new_value: string | null;
    actor_id: number | null;
    actor_email: string | null;
    created_at: string;
}

export interface AuditEntryPage {
    entries: AuditEntry[];
    total: number;
    page: number;
    per_page: number;
}

// A row of the backend's users table: who records are attributed to.
export interface User {
    id: number;
    email: string;
    created_at: string;
}

export interface Organization {
    id: number;
    name: string;
    website: string | null;
    industry: string | null;
    notes: string | null;
    business_address: string | null;
    bank_details: string | null;
    currencies: Currency[];
    created_by_id: number | null;
    updated_by_id: number | null;
    created_by_email: string | null;
    updated_by_email: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

export interface Contact {
    id: number;
    organization_id: number;
    name: string;
    email: string | null;
    phone: string | null;
    job_title: string | null;
    status: ContactStatus;
    created_by_id: number | null;
    updated_by_id: number | null;
    created_by_email: string | null;
    updated_by_email: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

export interface Deal {
    id: number;
    organization_id: number;
    contact_id: number | null;
    name: string;
    stage: DealStage;
    currency: Currency;
    value_cents: number;
    probability: number;
    expected_close_date: string | null;
    actual_close_date: string | null;
    position: number;
    created_by_id: number | null;
    updated_by_id: number | null;
    created_by_email: string | null;
    updated_by_email: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

export interface Activity {
    id: number;
    contact_id: number | null;
    deal_id: number | null;
    type: ActivityType;
    description: string;
    happened_at: string;
    follow_up_date: string | null;
    done: boolean;
    created_by_id: number | null;
    updated_by_id: number | null;
    created_by_email: string | null;
    updated_by_email: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

// Payload shapes for create/update calls. Attribution is not part of a
// payload: the backend records created_by_id/updated_by_id from the
// authenticated user on every request.
export type OrganizationInput = {
    name: string;
    website?: string | null;
    industry?: string | null;
    notes?: string | null;
    business_address?: string | null;
    bank_details?: string | null;
    currencies?: Currency[];
};

export type ContactInput = {
    name: string;
    organization_id: number;
    email?: string | null;
    phone?: string | null;
    job_title?: string | null;
    status?: ContactStatus;
};

export type DealInput = {
    name: string;
    organization_id: number;
    contact_id?: number | null;
    stage?: DealStage;
    currency?: Currency;
    value_cents?: number;
    probability?: number;
    expected_close_date?: string | null;
    actual_close_date?: string | null;
    position?: number;
};

export type ActivityInput = {
    contact_id?: number | null;
    deal_id?: number | null;
    type?: ActivityType;
    description: string;
    happened_at?: string;
    follow_up_date?: string | null;
    done?: boolean;
};
