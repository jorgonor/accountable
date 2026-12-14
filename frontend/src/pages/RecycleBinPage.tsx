// Recycle bin page (/recycle-bin): view soft-deleted records, restore them
// (an organization restore restores its linked contacts, deals and
// activities), or purge (hard-remove). Confirmations state what will happen
// to linked records.

import { useMemo, useState } from 'react';
import { api, errorMessage, type RecycleBin } from '../lib/api';
import { useResource } from '../lib/hooks';
import { formatCurrency, formatDateTime, formatNumber } from '../lib/format';
import type { Activity, Contact, Deal, Organization } from '../types';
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
  message: React.ReactNode;
}

function orgName(orgs: Organization[], organizationId: number | null): string | null {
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
// purge nulls the contact references on deals and activities (and is only
// allowed once any active deals that reference it have been deleted).
function purgeMessage(type: string, name: string): React.ReactNode {
  switch (type) {
    case 'organizations':
      return (
        <>
          <p>Permanently delete “{name}”.</p>
          <p>This also permanently removes its contacts, deals and their activities.</p>
          <p>This cannot be undone, and the record will be gone for good.</p>
        </>
      );
    case 'contacts':
      return (
        <>
          <p>Permanently delete “{name}”.</p>
          <p>Active deals that list this contact as their main contact must be deleted first.</p>
          <p>This cannot be undone, and the record will be gone for good.</p>
        </>
      );
    case 'deals':
      return (
        <>
          <p>Permanently delete “{name}”.</p>
          <p>This also permanently removes its activities.</p>
          <p>This cannot be undone, and the record will be gone for good.</p>
        </>
      );
    default:
      return (
        <>
          <p>Permanently delete “{name}”.</p>
          <p>This cannot be undone, and the record will be gone for good.</p>
        </>
      );
  }
}

function restoreMessage(type: string, id: number, name: string, bin: RecycleBin | null): React.ReactNode {
  switch (type) {
    case 'organizations': {
      const contacts = (bin?.contacts ?? []).filter((c) => c.organization_id === id).length;
      const deals = (bin?.deals ?? []).filter((d) => d.organization_id === id).length;
      let activities = 0;
      const contactIds = (bin?.contacts ?? []).filter((c) => c.organization_id === id).map((c) => c.id);
      const dealIds = (bin?.deals ?? []).filter((d) => d.organization_id === id).map((d) => d.id);
      if (contactIds.length) {
        activities += (bin?.activities ?? []).filter((a) => a.contact_id !== null && contactIds.includes(a.contact_id)).length;
      }
      if (dealIds.length) {
        activities += (bin?.activities ?? []).filter((a) => a.deal_id !== null && dealIds.includes(a.deal_id)).length;
      }
      const parts: string[] = [];
      if (contacts) parts.push(`${formatNumber(contacts)} ${contacts === 1 ? 'contact' : 'contacts'}`);
      if (deals) parts.push(`${formatNumber(deals)} ${deals === 1 ? 'deal' : 'deals'}`);
      if (activities) parts.push(`${formatNumber(activities)} ${activities === 1 ? 'activity' : 'activities'}`);
      const linked = parts.length ? `, also restoring ${enumerateList(parts)}` : '';
      return (
        <>
          <p>Restoring “{name}” brings this organization back{linked}.</p>
          <p>Its linked records will be usable again immediately.</p>
        </>
      );
    }
    case 'contacts':
      return <p>Restoring “{name}” brings this contact back.</p>;
    case 'deals':
      return <p>Restoring “{name}” brings this deal back.</p>;
    case 'activities':
      return <p>Restoring “{name}” brings this activity back.</p>;
    default:
      return <p>Restoring “{name}”.</p>;
  }
}

export function RecycleBinPage() {
  const bin = useResource(() => api.recycleBin.list(), []);
  const toast = useToast();
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null); // "${action}/${type}/${id}"

  const organizations = bin.data?.organizations ?? [];
  const contacts = bin.data?.contacts ?? [];
  const deals = bin.data?.deals ?? [];
  const activities = bin.data?.activities ?? [];

  const allRecords = useMemo(() => {
    const result: Array<{ type: string; record: Organization | Contact | Deal | Activity }> = [];
    for (const org of organizations) result.push({ type: 'organizations', record: org });
    for (const contact of contacts) result.push({ type: 'contacts', record: contact });
    for (const deal of deals) result.push({ type: 'deals', record: deal });
    for (const activity of activities) result.push({ type: 'activities', record: activity });
    return result;
  }, [organizations, contacts, deals, activities]);

  const empty = allRecords.length === 0;

  const saveKey = (action: string, type: string, id: number): string => `${action}/${type}/${id}`;
  const saving = (action: string, type: string, id: number): boolean => savingId === saveKey(action, type, id);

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
      toast.notify('error', `Could not ${pending.action} the record: ${errorMessage(err)}`);
    } finally {
      setSavingId(null);
    }
  }

  if (bin.error) return <ErrorNotice message={bin.error} />;
  if (bin.loading || !bin.data) {
    return (
      <div className="page">
        <PageHeader title="Recycle bin" subtitle="Soft-deleted records, ready to restore or purge." />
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
            <button type="button" className="button button-primary" onClick={() => bin.reload()}>
              Refresh
            </button>
          }
        />
      )}

      {!empty && (
        <>
          {organizations.length > 0 && (
            <section className="bin-section">
              <h2>Organizations</h2>
              <ul className="bin-list">
                {organizations.map((org) => (
                  <li key={org.id} className="bin-item">
                    <div className="bin-item-body">
                      <div className="bin-item-name">{org.name}</div>
                      <div className="bin-item-meta">Deleted {formatDateTime(org.deleted_at ?? '')}</div>
                    </div>
                    <div className="bin-item-actions">
                      <button
                        type="button"
                        className="button"
                        disabled={saving('restore', 'organizations', org.id)}
                        onClick={() =>
                          setPending({
                            action: 'restore',
                            type: 'organizations',
                            id: org.id,
                            name: org.name,
                            message: restoreMessage('organizations', org.id, org.name, bin.data),
                          })
                        }
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving('purge', 'organizations', org.id)}
                        onClick={() =>
                          setPending({
                            action: 'purge',
                            type: 'organizations',
                            id: org.id,
                            name: org.name,
                            message: purgeMessage('organizations', org.name),
                          })
                        }
                      >
                        Purge
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {contacts.length > 0 && (
            <section className="bin-section">
              <h2>Contacts</h2>
              <ul className="bin-list">
                {contacts.map((contact) => (
                  <li key={contact.id} className="bin-item">
                    <div className="bin-item-body">
                      <div className="bin-item-name">{contact.name}</div>
                      <div className="bin-item-meta">
                        {orgName(organizations, contact.organization_id)} · Deleted {formatDateTime(contact.deleted_at ?? '')}
                      </div>
                    </div>
                    <div className="bin-item-actions">
                      <button
                        type="button"
                        className="button"
                        disabled={saving('restore', 'contacts', contact.id)}
                        onClick={() =>
                          setPending({
                            action: 'restore',
                            type: 'contacts',
                            id: contact.id,
                            name: contact.name,
                            message: restoreMessage('contacts', contact.id, contact.name, bin.data),
                          })
                        }
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving('purge', 'contacts', contact.id)}
                        onClick={() =>
                          setPending({
                            action: 'purge',
                            type: 'contacts',
                            id: contact.id,
                            name: contact.name,
                            message: purgeMessage('contacts', contact.name),
                          })
                        }
                      >
                        Purge
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {deals.length > 0 && (
            <section className="bin-section">
              <h2>Deals</h2>
              <ul className="bin-list">
                {deals.map((deal) => (
                  <li key={deal.id} className="bin-item">
                    <div className="bin-item-body">
                      <div className="bin-item-name">{deal.name}</div>
                      <div className="bin-item-meta">
                        {formatCurrency(deal.value_cents)} ·
                        {deal.stage.charAt(0).toUpperCase() + deal.stage.slice(1)} ·
                        Deleted {formatDateTime(deal.deleted_at ?? '')}
                      </div>
                    </div>
                    <div className="bin-item-actions">
                      <button
                        type="button"
                        className="button"
                        disabled={saving('restore', 'deals', deal.id)}
                        onClick={() =>
                          setPending({
                            action: 'restore',
                            type: 'deals',
                            id: deal.id,
                            name: deal.name,
                            message: restoreMessage('deals', deal.id, deal.name, bin.data),
                          })
                        }
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving('purge', 'deals', deal.id)}
                        onClick={() =>
                          setPending({
                            action: 'purge',
                            type: 'deals',
                            id: deal.id,
                            name: deal.name,
                            message: purgeMessage('deals', deal.name),
                          })
                        }
                      >
                        Purge
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {activities.length > 0 && (
            <section className="bin-section">
              <h2>Activities</h2>
              <ul className="bin-list">
                {activities.map((activity) => (
                  <li key={activity.id} className="bin-item">
                    <div className="bin-item-body">
                      <div className="bin-item-name">{activity.description}</div>
                      <div className="bin-item-meta">
                        {activity.type.charAt(0).toUpperCase() + activity.type.slice(1)} ·
                        Deleted {formatDateTime(activity.deleted_at ?? '')}
                      </div>
                    </div>
                    <div className="bin-item-actions">
                      <button
                        type="button"
                        className="button"
                        disabled={saving('restore', 'activities', activity.id)}
                        onClick={() =>
                          setPending({
                            action: 'restore',
                            type: 'activities',
                            id: activity.id,
                            name: activity.description,
                            message: restoreMessage('activities', activity.id, activity.description, bin.data),
                          })
                        }
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving('purge', 'activities', activity.id)}
                        onClick={() =>
                          setPending({
                            action: 'purge',
                            type: 'activities',
                            id: activity.id,
                            name: activity.description,
                            message: purgeMessage('activities', activity.description),
                          })
                        }
                      >
                        Purge
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={pending ? (pending.action === 'restore' ? `Restore “${pending.name}”?` : `Purge “${pending.name}”?`) : ''}
        message={pending ? pending.message : null}
        confirmLabel={pending ? (pending.action === 'restore' ? 'Restore' : 'Purge') : 'Restore'}
        cancelLabel="Cancel"
        destructive={pending ? pending.action === 'purge' : false}
        onConfirm={handleConfirm}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
