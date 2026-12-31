// Domain constants shared across pages and forms.

import type {
    ActivityType,
    ContactStatus,
    Currency,
    DealStage,
} from '../types';

export const CURRENCIES: Currency[] = ['USD', 'EUR', 'CHF', 'GBP'];

export function currencyLabel(currency: Currency): string {
    return currency;
}

export const CONTACT_STATUSES: ContactStatus[] = [
    'lead',
    'qualified',
    'customer',
];

export const DEAL_STAGES: DealStage[] = [
    'new',
    'qualified',
    'proposal',
    'negotiation',
    'won',
    'lost',
];

// Pipeline order, used for sorting deals by stage.
export const STAGE_ORDER: Record<DealStage, number> = {
    new: 0,
    qualified: 1,
    proposal: 2,
    negotiation: 3,
    won: 4,
    lost: 5,
};

export const ACTIVITY_TYPES: ActivityType[] = ['note', 'call', 'email'];

// Default probability of close per stage (docs/spec.md section 2.3).
export const STAGE_DEFAULT_PROBABILITY: Record<DealStage, number> = {
    new: 10,
    qualified: 25,
    proposal: 50,
    negotiation: 75,
    won: 100,
    lost: 0,
};

// Stages that count as open (everything except won and lost).
export const OPEN_STAGES: DealStage[] = [
    'new',
    'qualified',
    'proposal',
    'negotiation',
];

export function isOpenStage(stage: DealStage): boolean {
    return OPEN_STAGES.includes(stage);
}

// Display labels are Title Case; stored values stay lowercase.
export function statusLabel(status: ContactStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
}

export function stageLabel(stage: DealStage): string {
    return stage.charAt(0).toUpperCase() + stage.slice(1);
}

export function activityTypeLabel(type: ActivityType): string {
    return type.charAt(0).toUpperCase() + type.slice(1);
}
