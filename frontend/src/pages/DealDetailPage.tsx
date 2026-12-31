// Deal detail: its fields, a late-deal alert when it is still open after its
// expected close date, and its timeline (newest first), including
// "Moved from X to Y" stage-change entries.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useResource } from '../lib/hooks';
import { isDealLate } from '../lib/deals';
import {
    formatCurrency,
    formatDate,
    formatNumber,
    formatPercent,
} from '../lib/format';
import { stageLabel } from '../lib/constants';
import { Badge, stageTone } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { AuditSection } from '../components/AuditSection';
import { Timeline } from '../components/Timeline';
import { useToast } from '../components/Toast';
import { ActivityForm } from '../components/forms/ActivityForm';
import { DealForm } from '../components/forms/DealForm';
import type { Activity, Deal } from '../types';

function DealDetailsCard({
    record,
    organization,
    mainContact,
}: {
    record: Deal;
    organization: { id: number; name: string } | null;
    mainContact: { id: number; name: string } | null;
}) {
    return (
        <section className="card" aria-labelledby="deal-details-heading">
            <h2 id="deal-details-heading" className="panel-title">
                Deal details
            </h2>
            <dl className="detail-grid">
                <div>
                    <dt>Stage</dt>
                    <dd>
                        <Badge tone={stageTone(record.stage)}>
                            {stageLabel(record.stage)}
                        </Badge>
                    </dd>
                </div>
                <div>
                    <dt>Organization</dt>
                    <dd>
                        {organization ? (
                            <Link to={`/organizations/${organization.id}`}>
                                {organization.name}
                            </Link>
                        ) : (
                            '—'
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Main contact</dt>
                    <dd>
                        {mainContact ? (
                            <Link to={`/contacts/${mainContact.id}`}>
                                {mainContact.name}
                            </Link>
                        ) : (
                            '—'
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Value</dt>
                    <dd>
                        <span className="deal-value">
                            {formatCurrency(
                                record.value_cents,
                                record.currency ?? 'USD',
                            )}
                        </span>{' '}
                        <span className="muted small">
                            Original currency. Dashboard and pipeline totals
                            convert.
                        </span>
                    </dd>
                </div>
                <div>
                    <dt>Expected revenue</dt>
                    <dd className="num">
                        {formatCurrency(
                            Math.round(
                                (record.value_cents * record.probability) / 100,
                            ),
                            record.currency ?? 'USD',
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Probability of close</dt>
                    <dd className="num">{formatPercent(record.probability)}</dd>
                </div>
                <div>
                    <dt>Expected close date</dt>
                    <dd className="num">
                        {record.expected_close_date
                            ? formatDate(record.expected_close_date)
                            : '—'}
                    </dd>
                </div>
                <div>
                    <dt>Actual close date</dt>
                    <dd className="num">
                        {record.actual_close_date
                            ? formatDate(record.actual_close_date)
                            : '—'}
                    </dd>
                </div>
                <div>
                    <dt>Created by</dt>
                    <dd>{record.created_by_email ?? '—'}</dd>
                </div>
                <div>
                    <dt>Last updated by</dt>
                    <dd>{record.updated_by_email ?? '—'}</dd>
                </div>
            </dl>
        </section>
    );
}

export function DealDetailPage() {
    const { id } = useParams<{ id: string }>();
    const dealId = Number(id);
    const navigate = useNavigate();
    const toast = useToast();

    const deal = useResource(() => api.deals.get(dealId), [dealId]);
    const orgs = useResource(() => api.organizations.list(), []);
    const contacts = useResource(() => api.contacts.list(), []);
    const activities = useResource(
        () => api.activities.list({ deal_id: dealId }),
        [dealId],
    );

    const [activityFormOpen, setActivityFormOpen] = useState(false);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(
        null,
    );
    const [deletingActivity, setDeletingActivity] = useState<Activity | null>(
        null,
    );
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [editingDealOpen, setEditingDealOpen] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const organization = useMemo(
        () =>
            (orgs.data ?? []).find(
                (org) => org.id === deal.data?.organization_id,
            ) ?? null,
        [orgs.data, deal.data],
    );
    const mainContact = useMemo(
        () =>
            (contacts.data ?? []).find(
                (contact) => contact.id === deal.data?.contact_id,
            ) ?? null,
        [contacts.data, deal.data],
    );

    // Timeline newest first (the backend already orders this way; keep a
    // defensive sort so the UI never depends on it).
    const timeline = useMemo(() => {
        const items = [...(activities.data ?? [])];
        items.sort((a, b) => {
            const at = new Date(a.happened_at).getTime();
            const bt = new Date(b.happened_at).getTime();
            if (bt !== at) return bt - at;
            return b.id - a.id;
        });
        return items;
    }, [activities.data]);

    async function confirmDeleteDeal() {
        setDeleteError(null);
        try {
            await api.deals.remove(dealId);
            toast.notify('success', 'Deleted the deal.');
            navigate('/deals');
        } catch (err) {
            setDeleteError(errorMessage(err));
        }
    }

    async function confirmDeleteActivity() {
        if (!deletingActivity) return;
        try {
            await api.activities.remove(deletingActivity.id);
            toast.notify('success', 'Deleted the activity.');
            setDeletingActivity(null);
            activities.reload();
        } catch (err) {
            toast.notify('error', errorMessage(err));
        }
    }

    async function toggleDone(activity: Activity) {
        try {
            await api.activities.update(activity.id, { done: !activity.done });
            activities.reload();
        } catch (err) {
            toast.notify('error', errorMessage(err));
        }
    }

    if (deal.error) {
        return (
            <div className="page">
                <PageHeader title="Deal" />
                <ErrorNotice message={deal.error} />
                <p>
                    <Link to="/deals">Back to deals</Link>
                </p>
            </div>
        );
    }

    if (deal.loading || !deal.data) {
        return (
            <div className="page">
                <PageHeader title="Deal" />
                <p className="loading">Loading…</p>
            </div>
        );
    }

    const record: Deal = deal.data;
    const late = isDealLate(record);

    return (
        <div className="page">
            <PageHeader
                title={record.name}
                subtitle={
                    organization ? `Deal with ${organization.name}` : undefined
                }
                action={
                    <span className="row-actions">
                        <button
                            type="button"
                            className="button button-primary"
                            onClick={() => setEditingDealOpen(true)}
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

            {late && (
                <div className="late-banner" role="status">
                    This deal is still open after its expected close date.
                </div>
            )}

            <DealDetailsCard
                record={record}
                organization={organization}
                mainContact={mainContact}
            />

            <section aria-labelledby="deal-timeline-heading">
                <div className="section-head">
                    <h2 id="deal-timeline-heading">
                        Timeline ({formatNumber(timeline.length)})
                    </h2>
                    <button
                        type="button"
                        className="button button-primary"
                        onClick={() => {
                            setEditingActivity(null);
                            setActivityFormOpen(true);
                        }}
                    >
                        Log activity
                    </button>
                </div>
                <Timeline
                    activities={timeline}
                    onEdit={(activity) => {
                        setEditingActivity(activity);
                        setActivityFormOpen(true);
                    }}
                    onDelete={(activity) => setDeletingActivity(activity)}
                    onToggleDone={toggleDone}
                />
            </section>

            <AuditSection entityType="deal" entityRef={record.id} />

            <ActivityForm
                open={activityFormOpen}
                activity={editingActivity}
                dealId={record.id}
                onClose={() => setActivityFormOpen(false)}
                onSaved={() => {
                    setActivityFormOpen(false);
                    setEditingActivity(null);
                    toast.notify(
                        'success',
                        editingActivity
                            ? 'Saved the activity.'
                            : 'Activity logged.',
                    );
                    activities.reload();
                }}
            />

            <DealForm
                open={editingDealOpen}
                deal={record}
                organizations={orgs.data ?? []}
                contacts={contacts.data ?? []}
                onClose={() => setEditingDealOpen(false)}
                onSaved={() => {
                    setEditingDealOpen(false);
                    toast.notify('success', 'Saved the deal.');
                    deal.reload();
                    // A stage change writes a "Moved from X to Y" activity; refetch so
                    // the timeline shows it without a manual refresh.
                    activities.reload();
                }}
            />

            <ConfirmDialog
                open={confirmingDelete}
                title={`Delete ${record.name}?`}
                message={
                    <p>
                        Deleting this deal also deletes{' '}
                        {formatNumber(timeline.length)}{' '}
                        {timeline.length === 1 ? 'activity' : 'activities'}{' '}
                        logged against it. Deleted records can be restored from
                        the recycle bin.
                    </p>
                }
                onConfirm={confirmDeleteDeal}
                onCancel={() => {
                    setDeleteError(null);
                    setConfirmingDelete(false);
                }}
            />

            <ConfirmDialog
                open={deletingActivity !== null}
                title="Delete activity?"
                message={
                    <p>This activity will be removed from the timeline.</p>
                }
                onConfirm={confirmDeleteActivity}
                onCancel={() => setDeletingActivity(null)}
            />
        </div>
    );
}
