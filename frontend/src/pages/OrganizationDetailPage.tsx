// Organization detail: its fields plus the contacts and deals linked to it.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useResource, useTableState, type ColumnDef } from '../lib/hooks';
import { formatDate, formatCurrency, formatNumber } from '../lib/format';
import { stageLabel } from '../lib/constants';
import { statusTone, stageTone, Badge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { AuditSection } from '../components/AuditSection';
import { OrganizationForm } from '../components/forms/OrganizationForm';
import type { Contact, Deal, Organization } from '../types';

function BankDetailsField({ organization }: { organization: Organization }) {
    const [revealedBank, setRevealedBank] = useState<string | null>(null);
    async function reveal() {
        try {
            const r = await api.organizations.revealBankDetails(
                organization.id,
            );
            setRevealedBank(r.bank_details ?? '');
        } catch {
            setRevealedBank(organization.bank_details ?? '');
        }
    }
    return (
        <div>
            <dt>Bank details</dt>
            <dd>
                <span className="mono" aria-live="polite">
                    {revealedBank ?? organization.bank_details ?? '— none —'}
                </span>{' '}
                {organization.bank_details && revealedBank === null && (
                    <button
                        type="button"
                        className="button button-sm"
                        onClick={reveal}
                    >
                        Show
                    </button>
                )}
            </dd>
        </div>
    );
}

function OrganizationDetailsCard({
    organization,
}: {
    organization: Organization;
}) {
    return (
        <section className="card" aria-labelledby="org-details-heading">
            <h2 id="org-details-heading" className="panel-title">
                Organization details
            </h2>
            <dl className="detail-grid">
                <div>
                    <dt>Website</dt>
                    <dd>
                        {organization.website ? (
                            <a
                                href={organization.website}
                                target="_blank"
                                rel="noreferrer"
                            >
                                {organization.website}
                            </a>
                        ) : (
                            '—'
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Industry</dt>
                    <dd>{organization.industry ?? '—'}</dd>
                </div>
                <div>
                    <dt>Notes</dt>
                    <dd>{organization.notes ?? '—'}</dd>
                </div>
                <div>
                    <dt>Allowed currencies</dt>
                    <dd>
                        {(organization.currencies ?? []).length > 0 ? (
                            <span className="currency-chips">
                                {(organization.currencies ?? []).map(
                                    (currency) => (
                                        <span
                                            key={currency}
                                            className="currency-chip"
                                        >
                                            {currency}
                                        </span>
                                    ),
                                )}
                            </span>
                        ) : (
                            '—'
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Business address</dt>
                    <dd>{organization.business_address ?? '—'}</dd>
                </div>
                <BankDetailsField organization={organization} />
                <div>
                    <dt>Created by</dt>
                    <dd>{organization.created_by_email ?? '—'}</dd>
                </div>
                <div>
                    <dt>Last updated by</dt>
                    <dd>{organization.updated_by_email ?? '—'}</dd>
                </div>
            </dl>
        </section>
    );
}

export function OrganizationDetailPage() {
    const { id } = useParams<{ id: string }>();
    const orgId = Number(id);
    const navigate = useNavigate();
    const toast = useToast();

    const org = useResource(() => api.organizations.get(orgId), [orgId]);
    const contacts = useResource(() => api.contacts.list(), []);
    const deals = useResource(() => api.deals.list(), []);

    const [formOpen, setFormOpen] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const orgContacts = useMemo(
        () =>
            (contacts.data ?? []).filter(
                (contact) => contact.organization_id === orgId,
            ),
        [contacts.data, orgId],
    );
    const orgDeals = useMemo(
        () =>
            (deals.data ?? []).filter((deal) => deal.organization_id === orgId),
        [deals.data, orgId],
    );

    const contactColumns = useMemo<ColumnDef<Contact>[]>(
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
                key: 'job_title',
                header: 'Job title',
                sortValue: (contact) => (contact.job_title ?? '').toLowerCase(),
                render: (contact) => contact.job_title ?? '—',
            },
            {
                key: 'status',
                header: 'Status',
                sortValue: (contact) => contact.status,
                render: (contact) => (
                    <Badge tone={statusTone(contact.status)}>
                        {contact.status}
                    </Badge>
                ),
            },
            {
                key: 'email',
                header: 'Email',
                render: (contact) => contact.email ?? '—',
            },
            {
                key: 'created_by',
                header: 'Created by',
                sortValue: (contact) =>
                    (contact.created_by_email ?? '').toLowerCase(),
                render: (contact) => contact.created_by_email ?? '—',
            },
        ],
        [],
    );

    const dealColumns = useMemo<ColumnDef<Deal>[]>(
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
                key: 'stage',
                header: 'Stage',
                sortValue: (deal) => deal.stage,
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
        [],
    );

    const contactTable = useTableState(orgContacts, contactColumns, {
        searchText: (contact) =>
            [
                contact.name,
                contact.job_title ?? '',
                contact.email ?? '',
                contact.status,
                contact.created_by_email ?? '',
            ].join(' '),
        defaultSort: 'name',
    });
    const dealTable = useTableState(orgDeals, dealColumns, {
        searchText: (deal) =>
            [deal.name, deal.stage, deal.created_by_email ?? ''].join(' '),
        defaultSort: 'name',
    });

    async function confirmDelete() {
        setDeleteError(null);
        try {
            await api.organizations.remove(orgId);
            toast.notify(
                'success',
                'Deleted the organization and its linked records.',
            );
            navigate('/organizations');
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    if (org.error) {
        return (
            <div className="page">
                <PageHeader title="Organization" />
                <ErrorNotice message={org.error} />
                <p>
                    <Link to="/organizations">Back to organizations</Link>
                </p>
            </div>
        );
    }

    if (org.loading || !org.data) {
        return (
            <div className="page">
                <PageHeader title="Organization" />
                <p className="loading">Loading…</p>
            </div>
        );
    }

    const organization = org.data;

    return (
        <div className="page">
            <PageHeader
                title={organization.name}
                subtitle={organization.industry ?? undefined}
                action={
                    <span className="row-actions">
                        <button
                            type="button"
                            className="button"
                            onClick={() => setFormOpen(true)}
                        >
                            Edit
                        </button>
                        <button
                            type="button"
                            className="button button-danger"
                            onClick={() => setConfirmingDelete(true)}
                        >
                            Delete
                        </button>
                    </span>
                }
            />

            {deleteError && <ErrorNotice message={deleteError} />}

            <OrganizationDetailsCard organization={organization} />

            <section aria-labelledby="org-contacts-heading">
                <div className="section-head">
                    <h2 id="org-contacts-heading">
                        Contacts ({formatNumber(orgContacts.length)})
                    </h2>
                </div>
                <DataTable
                    rows={contactTable.visibleRows}
                    columns={contactColumns}
                    rowKey={(contact) => contact.id}
                    query={contactTable.query}
                    onQueryChange={contactTable.setQuery}
                    sortKey={contactTable.sortKey}
                    sortDir={contactTable.sortDir}
                    onSortToggle={contactTable.toggleSort}
                    searchPlaceholder="Search contacts"
                    emptyMessage="No contacts for this organization yet."
                    loading={contacts.loading}
                />
            </section>

            <section aria-labelledby="org-deals-heading">
                <div className="section-head">
                    <h2 id="org-deals-heading">
                        Deals ({formatNumber(orgDeals.length)})
                    </h2>
                </div>
                <DataTable
                    rows={dealTable.visibleRows}
                    columns={dealColumns}
                    rowKey={(deal) => deal.id}
                    query={dealTable.query}
                    onQueryChange={dealTable.setQuery}
                    sortKey={dealTable.sortKey}
                    sortDir={dealTable.sortDir}
                    onSortToggle={dealTable.toggleSort}
                    searchPlaceholder="Search deals"
                    emptyMessage="No deals for this organization yet."
                    loading={deals.loading}
                />
            </section>

            <AuditSection
                entityType="organization"
                entityRef={organization.id}
            />

            <OrganizationForm
                open={formOpen}
                organization={organization}
                onClose={() => setFormOpen(false)}
                onSaved={() => {
                    setFormOpen(false);
                    toast.notify('success', 'Saved the organization.');
                    org.reload();
                }}
            />

            <ConfirmDialog
                open={confirmingDelete}
                title={`Delete ${organization.name}?`}
                message={
                    <p>
                        Deleting this organization also deletes{' '}
                        {formatNumber(orgContacts.length)}{' '}
                        {orgContacts.length === 1 ? 'contact' : 'contacts'} and{' '}
                        {formatNumber(orgDeals.length)}{' '}
                        {orgDeals.length === 1 ? 'deal' : 'deals'}, and their
                        activities. Deleted records can be restored from the
                        recycle bin.
                    </p>
                }
                onConfirm={confirmDelete}
                onCancel={() => {
                    setDeleteError(null);
                    setConfirmingDelete(false);
                }}
            />
        </div>
    );
}
