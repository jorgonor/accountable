// Deals list: search, sortable headings, add, edit, delete.
// Deals still open after their expected close date stand out.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { STAGE_ORDER, stageLabel } from '../lib/constants';
import { isDealLate } from '../lib/deals';
import { useResource, useTableState, type ColumnDef } from '../lib/hooks';
import {
    formatCurrency,
    formatDate,
    formatNumber,
    formatPercent,
} from '../lib/format';
import type { Deal } from '../types';
import { Badge, stageTone } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { DealForm } from '../components/forms/DealForm';

export function DealsPage() {
    const deals = useResource(() => api.deals.list(), []);
    const orgs = useResource(() => api.organizations.list(), []);
    const contacts = useResource(() => api.contacts.list(), []);
    const toast = useToast();

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Deal | null>(null);
    const [deleteInfo, setDeleteInfo] = useState<{
        deal: Deal;
        activityCount: number;
    } | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const orgNameById = useMemo(() => {
        const map = new Map<number, string>();
        for (const org of orgs.data ?? []) map.set(org.id, org.name);
        return map;
    }, [orgs.data]);

    const contactNameById = useMemo(() => {
        const map = new Map<number, string>();
        for (const contact of contacts.data ?? [])
            map.set(contact.id, contact.name);
        return map;
    }, [contacts.data]);

    const columns = useMemo<ColumnDef<Deal>[]>(
        () => [
            {
                key: 'name',
                header: 'Name',
                sortValue: (deal) => deal.name.toLowerCase(),
                render: (deal) => (
                    <Link to={`/deals/${deal.id}`}>{deal.name}</Link>
                ),
            },
            {
                key: 'organization',
                header: 'Organization',
                sortValue: (deal) =>
                    (orgNameById.get(deal.organization_id) ?? '').toLowerCase(),
                render: (deal) => (
                    <Link to={`/organizations/${deal.organization_id}`}>
                        {orgNameById.get(deal.organization_id) ?? '—'}
                    </Link>
                ),
            },
            {
                key: 'contact',
                header: 'Main contact',
                sortValue: (deal) =>
                    deal.contact_id !== null
                        ? (contactNameById.get(deal.contact_id) ?? '')
                        : '',
                render: (deal) =>
                    deal.contact_id !== null ? (
                        <Link to={`/contacts/${deal.contact_id}`}>
                            {contactNameById.get(deal.contact_id) ?? '—'}
                        </Link>
                    ) : (
                        '—'
                    ),
            },
            {
                key: 'stage',
                header: 'Stage',
                sortValue: (deal) => STAGE_ORDER[deal.stage],
                render: (deal) => (
                    <Badge tone={stageTone(deal.stage)}>
                        {stageLabel(deal.stage)}
                    </Badge>
                ),
            },
            {
                key: 'value',
                header: 'Value',
                sortValue: (deal) => deal.value_cents,
                numeric: true,
                render: (deal) =>
                    formatCurrency(deal.value_cents, deal.currency ?? 'USD'),
            },
            {
                key: 'probability',
                header: 'Probability',
                sortValue: (deal) => deal.probability,
                numeric: true,
                render: (deal) => formatPercent(deal.probability),
            },
            {
                key: 'expected_close_date',
                header: 'Expected close',
                sortValue: (deal) => deal.expected_close_date ?? '',
                render: (deal) =>
                    deal.expected_close_date
                        ? formatDate(deal.expected_close_date)
                        : '—',
            },
            {
                key: 'created_by',
                header: 'Created by',
                sortValue: (deal) =>
                    (deal.created_by_email ?? '').toLowerCase(),
                render: (deal) => deal.created_by_email ?? '—',
            },
        ],
        [orgNameById, contactNameById],
    );

    const table = useTableState(deals.data ?? [], columns, {
        searchText: (deal) =>
            [
                deal.name,
                orgNameById.get(deal.organization_id) ?? '',
                deal.contact_id !== null
                    ? (contactNameById.get(deal.contact_id) ?? '')
                    : '',
                deal.stage,
                deal.created_by_email ?? '',
            ].join(' '),
        defaultSort: 'name',
    });

    async function askDelete(deal: Deal) {
        setDeleteError(null);
        try {
            const activities = await api.activities.list({ deal_id: deal.id });
            setDeleteInfo({ deal, activityCount: activities.length });
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    async function confirmDelete() {
        if (!deleteInfo) return;
        setDeleteError(null);
        try {
            await api.deals.remove(deleteInfo.deal.id);
            toast.notify('success', `Deleted ${deleteInfo.deal.name}.`);
            setDeleteInfo(null);
            deals.reload();
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    return (
        <div className="page">
            <PageHeader
                title="Deals"
                subtitle="The potential sales, with stage, value and close date."
                action={
                    <button
                        type="button"
                        className="button button-primary"
                        onClick={() => {
                            setEditing(null);
                            setFormOpen(true);
                        }}
                    >
                        Add deal
                    </button>
                }
            />

            {deals.error && <ErrorNotice message={deals.error} />}
            {deleteError && <ErrorNotice message={deleteError} />}

            {!deals.error && (
                <DataTable
                    rows={table.visibleRows}
                    columns={columns}
                    rowKey={(deal) => deal.id}
                    query={table.query}
                    onQueryChange={table.setQuery}
                    sortKey={table.sortKey}
                    sortDir={table.sortDir}
                    onSortToggle={table.toggleSort}
                    searchPlaceholder="Search deals"
                    emptyMessage="No deals yet. Add your first one."
                    loading={deals.loading}
                    rowClassName={(deal) =>
                        isDealLate(deal) ? 'row-late' : undefined
                    }
                    renderRowActions={(deal) => (
                        <span className="row-actions">
                            <button
                                type="button"
                                className="link-button"
                                aria-label={`Edit ${deal.name}`}
                                onClick={() => {
                                    setEditing(deal);
                                    setFormOpen(true);
                                }}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                className="link-button danger"
                                aria-label={`Delete ${deal.name}`}
                                onClick={() => askDelete(deal)}
                            >
                                Delete
                            </button>
                        </span>
                    )}
                />
            )}

            <DealForm
                open={formOpen}
                deal={editing}
                organizations={orgs.data ?? []}
                contacts={contacts.data ?? []}
                onClose={() => setFormOpen(false)}
                onSaved={(deal) => {
                    setFormOpen(false);
                    toast.notify(
                        'success',
                        editing ? `Saved ${deal.name}.` : `Added ${deal.name}.`,
                    );
                    deals.reload();
                }}
            />

            <ConfirmDialog
                open={deleteInfo !== null}
                title={deleteInfo ? `Delete ${deleteInfo.deal.name}?` : ''}
                message={
                    deleteInfo ? (
                        <p>
                            Deleting this deal also deletes{' '}
                            {formatNumber(deleteInfo.activityCount)}{' '}
                            {deleteInfo.activityCount === 1
                                ? 'activity'
                                : 'activities'}{' '}
                            logged against it. Deleted records can be restored
                            from the recycle bin.
                        </p>
                    ) : null
                }
                onConfirm={confirmDelete}
                onCancel={() => {
                    setDeleteError(null);
                    setDeleteInfo(null);
                }}
            />
        </div>
    );
}
