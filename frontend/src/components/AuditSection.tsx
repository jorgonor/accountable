import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AuditEntry } from '../types';
import { Badge, type BadgeProps } from './Badge';

const ACTION_LABELS: Record<string, string> = {
    add: 'Add',
    edit: 'Edit',
    remove: 'Remove',
};

const ACTION_TONES: Record<string, NonNullable<BadgeProps['tone']>> = {
    add: 'sea',
    edit: 'marigold',
    remove: 'raspberry',
};

interface AuditSectionProps {
    entityType: string;
    entityRef: string | number;
}

export function AuditSection({ entityType, entityRef }: AuditSectionProps) {
    const [entries, setEntries] = useState<AuditEntry[]>([]);
    const [expanded, setExpanded] = useState<Set<number>>(new Set());
    const [revealed, setRevealed] = useState<
        Record<number, { previous: string | null; next: string | null }>
    >({});
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        api.auditLog
            .list({
                entity_type: entityType,
                entity_ref: String(entityRef),
                page: 1,
                per_page: 100,
            })
            .then((page) => {
                if (!cancelled) setEntries(page.entries);
            })
            .catch((err) => {
                if (!cancelled) setError(errorMessage(err));
            });
        return () => {
            cancelled = true;
        };
    }, [entityType, entityRef]);

    function toggle(id: number) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    async function reveal(entry: AuditEntry) {
        try {
            const result = await api.auditLog.revealBankDetails(entry.id);
            setRevealed((prev) => ({
                ...prev,
                [entry.id]: {
                    previous: result.previous_value,
                    next: result.new_value,
                },
            }));
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    function valueText(entry: AuditEntry): string {
        const rev = revealed[entry.id];
        const prev = rev ? rev.previous : entry.previous_value;
        const next = rev ? rev.next : entry.new_value;
        if (entry.action === 'edit') {
            return `${prev ?? '—'} → ${next ?? '—'}`;
        }
        if (entry.action === 'remove') return `${prev ?? '—'}`;
        return `${next ?? '—'}`;
    }

    return (
        <section aria-labelledby="audit-heading" className="card audit-section">
            <div className="section-head">
                <h2 id="audit-heading">Audit</h2>
            </div>
            {error && (
                <p className="form-error" role="alert">
                    {error}
                </p>
            )}
            {entries.length === 0 && !error && (
                <p className="audit-empty">No audit entries yet.</p>
            )}
            <ul className="audit-list">
                {entries.map((entry) => (
                    <li key={entry.id} className="audit-item">
                        <button
                            type="button"
                            className="audit-head"
                            aria-expanded={expanded.has(entry.id)}
                            onClick={() => toggle(entry.id)}
                        >
                            <span className="audit-who">
                                {entry.actor_email ?? 'Unknown user'}
                            </span>
                            <span className="audit-when">
                                {formatDateTime(entry.created_at)}
                            </span>
                            <Badge
                                tone={ACTION_TONES[entry.action] ?? 'cerulean'}
                            >
                                {ACTION_LABELS[entry.action] ?? entry.action}
                            </Badge>
                            <span>
                                {entry.entity_type} {entry.entity_ref} ·{' '}
                                <b>{entry.field}</b>
                            </span>
                        </button>
                        {expanded.has(entry.id) && (
                            <div className="audit-detail" aria-live="polite">
                                <span className="mono">{valueText(entry)}</span>
                                {entry.field === 'bank_details' &&
                                    !revealed[entry.id] && (
                                        <button
                                            type="button"
                                            className="button button-sm"
                                            onClick={() => reveal(entry)}
                                        >
                                            Show
                                        </button>
                                    )}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
