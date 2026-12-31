// Contact detail: organization link, status, and a timeline of everything
// that has happened with them (newest first), including stage-change entries
// from deals where they are the main contact.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useResource } from '../lib/hooks';
import { formatNumber } from '../lib/format';
import { statusLabel } from '../lib/constants';
import { Badge, statusTone } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { AuditSection } from '../components/AuditSection';
import { Timeline } from '../components/Timeline';
import { useToast } from '../components/Toast';
import { ActivityForm } from '../components/forms/ActivityForm';
import { ContactForm } from '../components/forms/ContactForm';
import type { Activity } from '../types';

function isStageChange(activity: Activity): boolean {
    return activity.description.startsWith('Moved from ');
}

export function ContactDetailPage() {
    const { id } = useParams<{ id: string }>();
    const contactId = Number(id);
    const navigate = useNavigate();
    const toast = useToast();

    const contact = useResource(() => api.contacts.get(contactId), [contactId]);
    const orgs = useResource(() => api.organizations.list(), []);
    const deals = useResource(() => api.deals.list(), []);
    const activities = useResource(() => api.activities.list(), []);

    const [activityFormOpen, setActivityFormOpen] = useState(false);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(
        null,
    );
    const [deletingActivity, setDeletingActivity] = useState<Activity | null>(
        null,
    );
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [editingContactOpen, setEditingContactOpen] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const organization = useMemo(
        () =>
            (orgs.data ?? []).find(
                (org) => org.id === contact.data?.organization_id,
            ) ?? null,
        [orgs.data, contact.data],
    );

    // Timeline: activities logged with this contact, plus stage-change entries
    // from deals where this contact is the main contact. Newest first.
    const timeline = useMemo(() => {
        if (!contact.data) return [];
        const mainDealIds = new Set(
            (deals.data ?? [])
                .filter((deal) => deal.contact_id === contact.data?.id)
                .map((deal) => deal.id),
        );
        const mine = (activities.data ?? []).filter(
            (activity) =>
                activity.contact_id === contact.data?.id ||
                (activity.deal_id !== null &&
                    mainDealIds.has(activity.deal_id) &&
                    isStageChange(activity)),
        );
        return [...mine].sort((a, b) => {
            const at = new Date(a.happened_at).getTime();
            const bt = new Date(b.happened_at).getTime();
            if (bt !== at) return bt - at;
            return b.id - a.id;
        });
    }, [contact.data, deals.data, activities.data]);

    const mainDealCount = useMemo(
        () =>
            (deals.data ?? []).filter((deal) => deal.contact_id === contactId)
                .length,
        [deals.data, contactId],
    );

    // Activities logged directly with this contact (these are the ones hidden
    // when the contact is deleted; stage-change entries on deals remain).
    const ownActivityCount = useMemo(
        () =>
            (activities.data ?? []).filter(
                (activity) => activity.contact_id === contactId,
            ).length,
        [activities.data, contactId],
    );

    async function confirmDeleteContact() {
        setDeleteError(null);
        try {
            await api.contacts.remove(contactId);
            toast.notify('success', 'Deleted the contact.');
            navigate('/contacts');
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

    if (contact.error) {
        return (
            <div className="page">
                <PageHeader title="Contact" />
                <ErrorNotice message={contact.error} />
                <p>
                    <Link to="/contacts">Back to contacts</Link>
                </p>
            </div>
        );
    }

    if (contact.loading || !contact.data) {
        return (
            <div className="page">
                <PageHeader title="Contact" />
                <p className="loading">Loading…</p>
            </div>
        );
    }

    const person = contact.data;

    return (
        <div className="page">
            <PageHeader
                title={person.name}
                subtitle={person.job_title ?? undefined}
                action={
                    <span className="row-actions">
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
                        <button
                            type="button"
                            className="button"
                            onClick={() => setEditingContactOpen(true)}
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

            <section className="card" aria-labelledby="contact-details-heading">
                <h2 id="contact-details-heading" className="panel-title">
                    Contact details
                </h2>
                <dl className="detail-grid">
                    <div>
                        <dt>Status</dt>
                        <dd>
                            <Badge tone={statusTone(person.status)}>
                                {statusLabel(person.status)}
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
                        <dt>Email</dt>
                        <dd>{person.email ?? '—'}</dd>
                    </div>
                    <div>
                        <dt>Phone</dt>
                        <dd className="mono">{person.phone ?? '—'}</dd>
                    </div>
                    <div>
                        <dt>Main contact on deals</dt>
                        <dd>{formatNumber(mainDealCount)}</dd>
                    </div>
                    <div>
                        <dt>Created by</dt>
                        <dd>{person.created_by_email ?? '—'}</dd>
                    </div>
                    <div>
                        <dt>Last updated by</dt>
                        <dd>{person.updated_by_email ?? '—'}</dd>
                    </div>
                </dl>
            </section>

            <AuditSection entityType="contact" entityRef={person.id} />

            <section aria-labelledby="contact-timeline-heading">
                <div className="section-head">
                    <h2 id="contact-timeline-heading">Timeline</h2>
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

            <ActivityForm
                open={activityFormOpen}
                activity={editingActivity}
                contactId={person.id}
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

            <ContactForm
                open={editingContactOpen}
                contact={person}
                organizations={orgs.data ?? []}
                onClose={() => setEditingContactOpen(false)}
                onSaved={() => {
                    setEditingContactOpen(false);
                    toast.notify('success', 'Saved the contact.');
                    contact.reload();
                }}
            />

            <ConfirmDialog
                open={confirmingDelete}
                title={`Delete ${person.name}?`}
                message={
                    <p>
                        Deleting this contact hides{' '}
                        {formatNumber(ownActivityCount)}{' '}
                        {ownActivityCount === 1 ? 'activity' : 'activities'}{' '}
                        logged with them. {formatNumber(mainDealCount)}{' '}
                        {mainDealCount === 1 ? 'deal names' : 'deals name'} this
                        contact as their main contact; those deals are not
                        deleted.
                    </p>
                }
                onConfirm={confirmDeleteContact}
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
