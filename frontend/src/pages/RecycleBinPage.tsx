// Recycle bin page (/recycle-bin): view soft-deleted records, restore them
// (an organization restore restores its linked contacts, deals and
// activities), or purge (hard-remove). Confirmations state what will happen
// to linked records.

import { useMemo, useState, type ReactNode } from 'react';
import { api, errorMessage, type RecycleBin } from '../lib/api';
import { useResource } from '../lib/hooks';
import { formatCurrency, formatDateTime, formatNumber } from '../lib/format';
import type { Contact, Deal, Organization } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';

interface PendingAction {
    action: 'restore' | 'purge';
    type: string;
    id: number;
    name: string;
    message: ReactNode;
}

function orgName(
    orgs: Organization[],
    organizationId: number | null,
): string | null {
    if (organizationId === null) return null;
    return orgs.find((org) => org.id === organizationId)?.name ?? null;
}

// Join list items the natural way: "1 contact, 1 deal and 1 activity".
function enumerateList(parts: string[]): string {
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0];
    return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// What purging does to the record and its linked records. Purge mirrors
// delete: an organization purge also hard-removes its contacts, deals and
// their activities; a deal purge also hard-removes its activities; a contact
// purge nulls the contact references on deals and activities. Purge only
// operates on soft-deleted records.
function purgeMessage(type: string, name: string): ReactNode {
    switch (type) {
        case 'organizations':
            return (
                <>
                    <p>Permanently delete “{name}”.</p>
                    <p>
                        This also permanently removes its contacts, deals and
                        their activities.
                    </p>
                    <p>
                        This cannot be undone, and the record will be gone for
                        good.
                    </p>
                </>
            );
        case 'contacts':
            return (
                <>
                    <p>Permanently delete “{name}”.</p>
                    <p>
                        Deals that list this contact as their main contact are
                        kept, with the contact reference cleared.
                    </p>
                    <p>
                        This cannot be undone, and the record will be gone for
                        good.
                    </p>
                </>
            );
        case 'deals':
            return (
                <>
                    <p>Permanently delete “{name}”.</p>
                    <p>This also permanently removes its activities.</p>
                    <p>
                        This cannot be undone, and the record will be gone for
                        good.
                    </p>
                </>
            );
        default:
            return (
                <>
                    <p>Permanently delete “{name}”.</p>
                    <p>
                        This cannot be undone, and the record will be gone for
                        good.
                    </p>
                </>
            );
    }
}

function restoreMessage(
    type: string,
    id: number,
    name: string,
    bin: RecycleBin | null,
): ReactNode {
    switch (type) {
        case 'organizations': {
            const contacts = (bin?.contacts ?? []).filter(
                (c) => c.organization_id === id,
            ).length;
            const deals = (bin?.deals ?? []).filter(
                (d) => d.organization_id === id,
            ).length;
            const parts: string[] = [];
            if (contacts)
                parts.push(
                    `${formatNumber(contacts)} ${contacts === 1 ? 'contact' : 'contacts'}`,
                );
            if (deals)
                parts.push(
                    `${formatNumber(deals)} ${deals === 1 ? 'deal' : 'deals'}`,
                );
            const linked = parts.length
                ? `, also restoring ${enumerateList(parts)}`
                : '';
            return (
                <>
                    <p>
                        Restoring “{name}” brings this organization back{linked}
                        .
                    </p>
                    <p>Its linked records will be usable again immediately.</p>
                </>
            );
        }
        case 'contacts':
            return <p>Restoring “{name}” brings this contact back.</p>;
        case 'deals':
            return <p>Restoring “{name}” brings this deal back.</p>;
        default:
            return <p>Restoring “{name}”.</p>;
    }
}

// Meta line shown under a record name in one bin section.
function binItemMeta(
    type: string,
    record: Organization | Contact | Deal,
    organizations: Organization[],
): ReactNode {
    if (type === 'contacts') {
        const contact = record as Contact;
        return (
            <>
                {orgName(organizations, contact.organization_id)} · Deleted{' '}
                {formatDateTime(contact.deleted_at ?? '')}
            </>
        );
    }
    if (type === 'deals') {
        const deal = record as Deal;
        return (
            <>
                {formatCurrency(deal.value_cents, deal.currency ?? 'USD')} ·{' '}
                {deal.stage.charAt(0).toUpperCase() + deal.stage.slice(1)} ·
                Deleted {formatDateTime(deal.deleted_at ?? '')}
            </>
        );
    }
    const org = record as Organization;
    return <>Deleted {formatDateTime(org.deleted_at ?? '')}</>;
}

interface BinSectionProps {
    title: string;
    records: Organization[] | Contact[] | Deal[];
    type: string;
    organizations: Organization[];
    bin: RecycleBin | null | undefined;
    saving: (action: string, type: string, id: number) => boolean;
    setPending: (action: PendingAction) => void;
}

function BinSection({
    title,
    records,
    type,
    organizations,
    bin,
    saving,
    setPending,
}: BinSectionProps) {
    if (records.length === 0) return null;
    return (
        <section className="bin-section">
            <h2>{title}</h2>
            <ul className="bin-list">
                {records.map((record) => {
                    const id = record.id;
                    const name = record.name;
                    return (
                        <li key={id} className="bin-item">
                            <div className="bin-item-body">
                                <div className="bin-item-name">{name}</div>
                                <div className="bin-item-meta">
                                    {binItemMeta(type, record, organizations)}
                                </div>
                            </div>
                            <div className="bin-item-actions">
                                <button
                                    type="button"
                                    className="button"
                                    disabled={saving('restore', type, id)}
                                    onClick={() =>
                                        setPending({
                                            action: 'restore',
                                            type,
                                            id,
                                            name,
                                            message: restoreMessage(
                                                type,
                                                id,
                                                name,
                                                bin ?? null,
                                            ),
                                        })
                                    }
                                >
                                    Restore
                                </button>
                                <button
                                    type="button"
                                    className="button button-danger"
                                    disabled={saving('purge', type, id)}
                                    onClick={() =>
                                        setPending({
                                            action: 'purge',
                                            type,
                                            id,
                                            name,
                                            message: purgeMessage(type, name),
                                        })
                                    }
                                >
                                    Purge
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function dialogTitle(pending: PendingAction | null): string {
    if (!pending) return '';
    return `${pending.action === 'restore' ? 'Restore' : 'Purge'} “${
        pending.name
    }”?`;
}

function dialogConfirmLabel(pending: PendingAction | null): string {
    if (!pending) return 'Restore';
    return pending.action === 'restore' ? 'Restore' : 'Purge';
}

function dialogDestructive(pending: PendingAction | null): boolean {
    return pending ? pending.action === 'purge' : false;
}

export function RecycleBinPage() {
    const bin = useResource(() => api.recycleBin.list(), []);
    const toast = useToast();
    const [pending, setPending] = useState<PendingAction | null>(null);
    const [savingId, setSavingId] = useState<string | null>(null); // "${action}/${type}/${id}"

    const organizations = useMemo(
        () => bin.data?.organizations ?? [],
        [bin.data],
    );
    const contacts = useMemo(() => bin.data?.contacts ?? [], [bin.data]);
    const deals = useMemo(() => bin.data?.deals ?? [], [bin.data]);

    const allRecords = useMemo(() => {
        const result: Array<{
            type: string;
            record: Organization | Contact | Deal;
        }> = [];
        for (const org of organizations)
            result.push({ type: 'organizations', record: org });
        for (const contact of contacts)
            result.push({ type: 'contacts', record: contact });
        for (const deal of deals) result.push({ type: 'deals', record: deal });
        return result;
    }, [organizations, contacts, deals]);

    const empty = allRecords.length === 0;

    const saveKey = (action: string, type: string, id: number): string =>
        `${action}/${type}/${id}`;
    const saving = (action: string, type: string, id: number): boolean =>
        savingId === saveKey(action, type, id);

    async function handleConfirm() {
        if (!pending) return;
        setSavingId(saveKey(pending.action, pending.type, pending.id));
        try {
            if (pending.action === 'restore') {
                await api.recycleBin.restore(pending.type, pending.id);
                toast.notify('success', `Restored “${pending.name}”.`);
            } else {
                await api.recycleBin.purge(pending.type, pending.id);
                toast.notify('success', `Purged “${pending.name}”.`);
            }
            setPending(null);
            bin.reload();
        } catch (err) {
            toast.notify(
                'error',
                `Could not ${pending.action} the record: ${errorMessage(err)}`,
            );
        } finally {
            setSavingId(null);
        }
    }

    if (bin.error) return <ErrorNotice message={bin.error} />;
    if (bin.loading || !bin.data) {
        return (
            <div className="page">
                <PageHeader
                    title="Recycle bin"
                    subtitle="Soft-deleted records, ready to restore or purge."
                />
                <p className="loading">Loading recycle bin…</p>
            </div>
        );
    }

    return (
        <div className="page recycle-bin-page">
            <PageHeader
                title="Recycle bin"
                subtitle="Soft-deleted records. Restore a record to bring it back, or purge it to remove it for good."
            />

            {empty && (
                <EmptyState
                    message="The recycle bin is empty. There's nothing to restore."
                    action={
                        <button
                            type="button"
                            className="button button-primary"
                            onClick={() => bin.reload()}
                        >
                            Refresh
                        </button>
                    }
                />
            )}

            {!empty && (
                <>
                    <BinSection
                        title="Organizations"
                        records={organizations}
                        type="organizations"
                        organizations={organizations}
                        bin={bin.data}
                        saving={saving}
                        setPending={setPending}
                    />
                    <BinSection
                        title="Contacts"
                        records={contacts}
                        type="contacts"
                        organizations={organizations}
                        bin={bin.data}
                        saving={saving}
                        setPending={setPending}
                    />
                    <BinSection
                        title="Deals"
                        records={deals}
                        type="deals"
                        organizations={organizations}
                        bin={bin.data}
                        saving={saving}
                        setPending={setPending}
                    />
                </>
            )}

            <ConfirmDialog
                open={pending !== null}
                title={dialogTitle(pending)}
                message={pending ? pending.message : null}
                confirmLabel={dialogConfirmLabel(pending)}
                cancelLabel="Cancel"
                destructive={dialogDestructive(pending)}
                onConfirm={handleConfirm}
                onCancel={() => setPending(null)}
            />
        </div>
    );
}
