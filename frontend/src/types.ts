// Shared TypeScript types matching the backend model (backend/models.py).

export type ContactStatus = 'lead' | 'qualified' | 'customer';

export type DealStage =
    'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export type ActivityType = 'note' | 'call' | 'email';

export interface Organization {
    id: number;
    name: string;
    website: string | null;
    industry: string | null;
    notes: string | null;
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
    value_cents: number;
    probability: number;
    expected_close_date: string | null;
    actual_close_date: string | null;
    position: number;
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
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

// Payload shapes for create/update calls.
export type OrganizationInput = {
    name: string;
    website?: string | null;
    industry?: string | null;
    notes?: string | null;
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
