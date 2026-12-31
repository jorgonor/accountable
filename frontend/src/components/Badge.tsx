// Small pill badge used for statuses, stages and flags.

import type { ReactNode } from 'react';

export interface BadgeProps {
    children: ReactNode;
    tone?: 'sea' | 'marigold' | 'coral' | 'cerulean' | 'raspberry' | 'neutral';
}

const TONES: Record<NonNullable<BadgeProps['tone']>, string> = {
    sea: 'badge-sea',
    marigold: 'badge-marigold',
    coral: 'badge-coral',
    cerulean: 'badge-cerulean',
    raspberry: 'badge-raspberry',
    neutral: 'badge-neutral',
};

export function Badge({ children, tone = 'neutral' }: BadgeProps) {
    return <span className={`badge ${TONES[tone]}`}>{children}</span>;
}

// Maps a deal stage to a brand tone (three side-by-side stages use Sea Green,
// Marigold and Coral; Cerulean fourth, Raspberry fifth).
export function stageTone(stage: string): BadgeProps['tone'] {
    switch (stage) {
        case 'new':
            return 'sea';
        case 'qualified':
            return 'marigold';
        case 'proposal':
            return 'coral';
        case 'negotiation':
            return 'cerulean';
        case 'won':
            return 'sea';
        case 'lost':
            return 'raspberry';
        default:
            return 'neutral';
    }
}

export function statusTone(status: string): BadgeProps['tone'] {
    switch (status) {
        case 'lead':
            return 'marigold';
        case 'qualified':
            return 'cerulean';
        case 'customer':
            return 'sea';
        default:
            return 'neutral';
    }
}
