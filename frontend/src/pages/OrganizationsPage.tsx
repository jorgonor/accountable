// Organizations list: search, sortable headings, add, edit and delete per row.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useResource, useTableState, type ColumnDef } from '../lib/hooks';
import { formatNumber } from '../lib/format';
import type { Organization } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { OrganizationForm } from '../components/forms/OrganizationForm';

function orgSearchText(org: Organization): string {
    return [
        org.name,
        org.industry ?? '',
        org.website ?? '',
        org.notes ?? '',
        org.created_by_email ?? '',
    ].join(' ');
}

export function OrganizationsPage() {
    const orgs = useResource(() => api.organizations.list(), []);
    const contacts = useResource(() => api.contacts.list(), []);
    const deals = useResource(() => api.deals.list(), []);
    const toast = useToast();

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Organization | null>(null);
    const [deleting, setDeleting] = useState<Organization | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const columns = useMemo<ColumnDef<Organization>[]>(
        () => [
            {
                key: 'name',
                header: 'Name',
                sortValue: (org) => org.name.toLowerCase(),
                render: (org) => (
                    <Link to={`/organizations/${org.id}`}>{org.name}</Link>
                ),
            },
            {
                key: 'industry',
                header: 'Industry',
                sortValue: (org) => (org.industry ?? '').toLowerCase(),
                render: (org) => org.industry ?? '—',
            },
            {
                key: 'website',
                header: 'Website',
                render: (org) =>
                    org.website ? (
                        <a href={org.website} target="_blank" rel="noreferrer">
                            {org.website}
                        </a>
                    ) : (
                        '—'
                    ),
            },
            {
                key: 'notes',
                header: 'Notes',
                render: (org) => (
                    <span className="truncate">{org.notes ?? '—'}</span>
                ),
            },
            {
                key: 'currencies',
                header: 'Currencies',
                sortValue: (org) => (org.currencies ?? []).join(', '),
                render: (org) =>
                    (org.currencies ?? []).length > 0 ? (
                        <span className="currency-chips">
                            {(org.currencies ?? []).map((currency) => (
                                <span key={currency} className="currency-chip">
                                    {currency}
                                </span>
                            ))}
                        </span>
                    ) : (
                        '—'
                    ),
            },
            {
                key: 'business_address',
                header: 'Business address',
                render: (org) => (
                    <span className="truncate">
                        {org.business_address ?? '—'}
                    </span>
                ),
            },
            {
                key: 'bank_details',
                header: 'Bank details',
                render: (org) =>
                    org.bank_details ? (
                        <span className="mono">{org.bank_details}</span>
                    ) : (
                        <span className="muted">— none —</span>
                    ),
            },
            {
                key: 'created_by',
                header: 'Created by',
                sortValue: (org) => (org.created_by_email ?? '').toLowerCase(),
                render: (org) => org.created_by_email ?? '—',
            },
        ],
        [],
    );

    const table = useTableState(orgs.data ?? [], columns, {
        searchText: orgSearchText,
        defaultSort: 'name',
    });

    function openAdd() {
        setEditing(null);
        setFormOpen(true);
    }

    function openEdit(org: Organization) {
        setEditing(org);
        setFormOpen(true);
    }

    async function confirmDelete() {
        if (!deleting) return;
        setDeleteError(null);
        try {
            await api.organizations.remove(deleting.id);
            toast.notify(
                'success',
                `Deleted ${deleting.name} and its linked records.`,
            );
            setDeleting(null);
            orgs.reload();
            contacts.reload();
            deals.reload();
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    // What deleting the chosen organization will do to its linked records.
    const deleteImpact = useMemo(() => {
        if (!deleting) return null;
        const contactCount = (contacts.data ?? []).filter(
            (contact) => contact.organization_id === deleting.id,
        ).length;
        const dealCount = (deals.data ?? []).filter(
            (deal) => deal.organization_id === deleting.id,
        ).length;
        return { contactCount, dealCount };
    }, [deleting, contacts.data, deals.data]);

    return (
        <div className="page">
            <PageHeader
                title="Organizations"
                subtitle="The companies we do business with."
                action={
                    <button
                        type="button"
                        className="button button-primary"
                        onClick={openAdd}
                    >
                        Add organization
                    </button>
                }
            />

            {orgs.error && <ErrorNotice message={orgs.error} />}
            {deleteError && <ErrorNotice message={deleteError} />}

            {!orgs.error && (
                <DataTable
                    rows={table.visibleRows}
                    columns={columns}
                    rowKey={(org) => org.id}
                    query={table.query}
                    onQueryChange={table.setQuery}
                    sortKey={table.sortKey}
                    sortDir={table.sortDir}
                    onSortToggle={table.toggleSort}
                    searchPlaceholder="Search organizations"
                    emptyMessage="No organizations yet. Add your first one."
                    loading={orgs.loading}
                    renderRowActions={(org) => (
                        <span className="row-actions">
                            <button
                                type="button"
                                className="link-button"
                                aria-label={`Edit ${org.name}`}
                                onClick={() => openEdit(org)}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                className="link-button danger"
                                aria-label={`Delete ${org.name}`}
                                onClick={() => setDeleting(org)}
                            >
                                Delete
                            </button>
                        </span>
                    )}
                />
            )}

            <p className="table-hint">
                Business addresses are shown in full. Bank details show only the
                last four characters; reveal is available on the organization
                detail page.
            </p>

            <OrganizationForm
                open={formOpen}
                organization={editing}
                onClose={() => setFormOpen(false)}
                onSaved={(org) => {
                    setFormOpen(false);
                    toast.notify(
                        'success',
                        editing ? `Saved ${org.name}.` : `Added ${org.name}.`,
                    );
                    orgs.reload();
                }}
            />

            <ConfirmDialog
                open={deleting !== null}
                title={`Delete ${deleting?.name ?? ''}?`}
                message={
                    deleting && deleteImpact ? (
                        <p>
                            Deleting this organization also deletes{' '}
                            {formatNumber(deleteImpact.contactCount)}{' '}
                            {deleteImpact.contactCount === 1
                                ? 'contact'
                                : 'contacts'}{' '}
                            and {formatNumber(deleteImpact.dealCount)}{' '}
                            {deleteImpact.dealCount === 1 ? 'deal' : 'deals'},
                            and their activities. Deleted records can be
                            restored from the recycle bin.
                        </p>
                    ) : null
                }
                onConfirm={confirmDelete}
                onCancel={() => {
                    setDeleteError(null);
                    setDeleting(null);
                }}
            />
        </div>
    );
}
