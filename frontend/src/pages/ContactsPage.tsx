// Contacts list: search, sortable headings, status filter, add, edit, delete.
// The status filter lives in the URL (?status=lead|qualified|customer).

import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { CONTACT_STATUSES, statusLabel } from '../lib/constants';
import { useResource, useTableState, type ColumnDef } from '../lib/hooks';
import { formatNumber } from '../lib/format';
import type { Contact, ContactStatus } from '../types';
import { Badge, statusTone } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { ContactForm } from '../components/forms/ContactForm';

function isContactStatus(value: string | null): value is ContactStatus {
    return value !== null && (CONTACT_STATUSES as string[]).includes(value);
}

export function ContactsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const statusParam = searchParams.get('status');
    const status = isContactStatus(statusParam) ? statusParam : null;

    const contacts = useResource(
        () => api.contacts.list(status ?? undefined),
        [status],
    );
    const orgs = useResource(() => api.organizations.list(), []);
    const toast = useToast();

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Contact | null>(null);
    const [deleteInfo, setDeleteInfo] = useState<{
        contact: Contact;
        activityCount: number;
        dealCount: number;
    } | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const orgNameById = useMemo(() => {
        const map = new Map<number, string>();
        for (const org of orgs.data ?? []) map.set(org.id, org.name);
        return map;
    }, [orgs.data]);

    const columns = useMemo<ColumnDef<Contact>[]>(
        () => [
            {
                key: 'name',
                header: 'Name',
                sortValue: (contact) => contact.name.toLowerCase(),
                render: (contact) => (
                    <Link to={`/contacts/${contact.id}`}>{contact.name}</Link>
                ),
            },
            {
                key: 'organization',
                header: 'Organization',
                sortValue: (contact) =>
                    (
                        orgNameById.get(contact.organization_id) ?? ''
                    ).toLowerCase(),
                render: (contact) => (
                    <Link to={`/organizations/${contact.organization_id}`}>
                        {orgNameById.get(contact.organization_id) ?? '—'}
                    </Link>
                ),
            },
            {
                key: 'job_title',
                header: 'Job title',
                sortValue: (contact) => (contact.job_title ?? '').toLowerCase(),
                render: (contact) => contact.job_title ?? '—',
            },
            {
                key: 'email',
                header: 'Email',
                render: (contact) => contact.email ?? '—',
            },
            {
                key: 'status',
                header: 'Status',
                sortValue: (contact) => contact.status,
                render: (contact) => (
                    <Badge tone={statusTone(contact.status)}>
                        {statusLabel(contact.status)}
                    </Badge>
                ),
            },
            {
                key: 'created_by',
                header: 'Created by',
                sortValue: (contact) =>
                    (contact.created_by_email ?? '').toLowerCase(),
                render: (contact) => contact.created_by_email ?? '—',
            },
        ],
        [orgNameById],
    );

    const table = useTableState(contacts.data ?? [], columns, {
        searchText: (contact) =>
            [
                contact.name,
                contact.email ?? '',
                contact.phone ?? '',
                contact.job_title ?? '',
                orgNameById.get(contact.organization_id) ?? '',
                contact.status,
                contact.created_by_email ?? '',
            ].join(' '),
        defaultSort: 'name',
    });

    function setStatus(next: ContactStatus | null) {
        const params = new URLSearchParams(searchParams);
        if (next === null) params.delete('status');
        else params.set('status', next);
        setSearchParams(params, { replace: true });
    }

    // Linked-record impact is fetched when Delete is asked for, so the
    // confirmation dialog can say exactly what will happen.
    async function askDelete(contact: Contact) {
        setDeleteError(null);
        try {
            const [activities, deals] = await Promise.all([
                api.activities.list({ contact_id: contact.id }),
                api.deals.list(),
            ]);
            const dealCount = deals.filter(
                (deal) => deal.contact_id === contact.id,
            ).length;
            if (dealCount > 0) {
                // An active deal lists this contact as its main contact, so the
                // backend refuses the soft-delete: only orphan contacts may be
                // removed. Surface that here instead of opening a confirm that would
                // just be rejected.
                setDeleteError(
                    `Cannot delete “${contact.name}”: ${dealCount} active deal(s) list it as their main contact. Delete those deals first, then delete the contact.`,
                );
                return;
            }
            setDeleteInfo({
                contact,
                activityCount: activities.length,
                dealCount,
            });
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    async function confirmDelete() {
        if (!deleteInfo) return;
        setDeleteError(null);
        try {
            await api.contacts.remove(deleteInfo.contact.id);
            toast.notify('success', `Deleted ${deleteInfo.contact.name}.`);
            setDeleteInfo(null);
            contacts.reload();
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    return (
        <div className="page">
            <PageHeader
                title="Contacts"
                subtitle="The people we deal with, including leads and customers."
                action={
                    <button
                        type="button"
                        className="button button-primary"
                        onClick={() => {
                            setEditing(null);
                            setFormOpen(true);
                        }}
                    >
                        Add contact
                    </button>
                }
            />

            <div
                className="filter-row"
                role="group"
                aria-label="Filter by status"
            >
                <button
                    type="button"
                    className={status === null ? 'chip active' : 'chip'}
                    aria-pressed={status === null}
                    onClick={() => setStatus(null)}
                >
                    All
                </button>
                {CONTACT_STATUSES.map((option) => (
                    <button
                        key={option}
                        type="button"
                        className={status === option ? 'chip active' : 'chip'}
                        aria-pressed={status === option}
                        onClick={() => setStatus(option)}
                    >
                        {statusLabel(option)}
                    </button>
                ))}
            </div>

            {contacts.error && <ErrorNotice message={contacts.error} />}
            {deleteError && <ErrorNotice message={deleteError} />}

            {!contacts.error && (
                <DataTable
                    rows={table.visibleRows}
                    columns={columns}
                    rowKey={(contact) => contact.id}
                    query={table.query}
                    onQueryChange={table.setQuery}
                    sortKey={table.sortKey}
                    sortDir={table.sortDir}
                    onSortToggle={table.toggleSort}
                    searchPlaceholder="Search contacts"
                    emptyMessage={
                        status === null
                            ? 'No contacts yet. Add your first one.'
                            : `No contacts with status ${statusLabel(status)}.`
                    }
                    loading={contacts.loading}
                    renderRowActions={(contact) => (
                        <span className="row-actions">
                            <button
                                type="button"
                                className="link-button"
                                aria-label={`Edit ${contact.name}`}
                                onClick={() => {
                                    setEditing(contact);
                                    setFormOpen(true);
                                }}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                className="link-button danger"
                                aria-label={`Delete ${contact.name}`}
                                onClick={() => askDelete(contact)}
                            >
                                Delete
                            </button>
                        </span>
                    )}
                />
            )}

            <ContactForm
                open={formOpen}
                contact={editing}
                organizations={orgs.data ?? []}
                onClose={() => setFormOpen(false)}
                onSaved={(contact) => {
                    setFormOpen(false);
                    toast.notify(
                        'success',
                        editing
                            ? `Saved ${contact.name}.`
                            : `Added ${contact.name}.`,
                    );
                    contacts.reload();
                }}
            />

            <ConfirmDialog
                open={deleteInfo !== null}
                title={deleteInfo ? `Delete ${deleteInfo.contact.name}?` : ''}
                message={
                    deleteInfo ? (
                        <p>
                            Deleting this contact hides{' '}
                            {formatNumber(deleteInfo.activityCount)}{' '}
                            {deleteInfo.activityCount === 1
                                ? 'activity'
                                : 'activities'}{' '}
                            logged with them.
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
