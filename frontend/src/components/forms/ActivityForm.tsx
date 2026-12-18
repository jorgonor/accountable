// Add/edit form for activities (note, call or email) with an optional
// follow-up date.

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../lib/api';
import { ACTIVITY_TYPES, activityTypeLabel } from '../../lib/constants';
import { nowDatetimeLocal } from '../../lib/format';
import type { Activity, ActivityType } from '../../types';
import { Modal } from '../Modal';
import { Field } from './Field';

interface ActivityFormProps {
    open: boolean;
    activity: Activity | null;
    contactId?: number | null;
    dealId?: number | null;
    onClose: () => void;
    onSaved: (activity: Activity) => void;
}

export function ActivityForm({
    open,
    activity,
    contactId,
    dealId,
    onClose,
    onSaved,
}: ActivityFormProps) {
    const [type, setType] = useState<ActivityType>('note');
    const [description, setDescription] = useState('');
    const [happenedAt, setHappenedAt] = useState('');
    const [followUpDate, setFollowUpDate] = useState('');
    const [done, setDone] = useState(false);
    const [descriptionError, setDescriptionError] = useState<string | null>(
        null,
    );
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setType(activity?.type ?? 'note');
        setDescription(activity?.description ?? '');
        setHappenedAt(
            activity ? activity.happened_at.slice(0, 16) : nowDatetimeLocal(),
        );
        setFollowUpDate(activity?.follow_up_date ?? '');
        setDone(activity?.done ?? false);
        setDescriptionError(null);
        setError(null);
        setSaving(false);
    }, [open, activity]);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (description.trim() === '') {
            setDescriptionError('Description is required.');
            return;
        }
        setDescriptionError(null);
        setError(null);
        setSaving(true);
        const payload = {
            type,
            description: description.trim(),
            happened_at: happenedAt === '' ? undefined : happenedAt,
            follow_up_date: followUpDate === '' ? null : followUpDate,
            done,
        };
        try {
            let saved: Activity;
            if (activity) {
                saved = await api.activities.update(activity.id, payload);
            } else {
                saved = await api.activities.create({
                    ...payload,
                    contact_id: contactId ?? null,
                    deal_id: dealId ?? null,
                });
            }
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    }

    return (
        <Modal
            open={open}
            title={activity ? 'Edit activity' : 'Log activity'}
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} noValidate>
                {error && (
                    <p className="form-error" aria-live="polite">
                        {error}
                    </p>
                )}
                <Field label="Type" htmlFor="activity-type">
                    <select
                        id="activity-type"
                        name="type"
                        value={type}
                        onChange={(event) =>
                            setType(event.target.value as ActivityType)
                        }
                    >
                        {ACTIVITY_TYPES.map((option) => (
                            <option key={option} value={option}>
                                {activityTypeLabel(option)}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field
                    label="Description"
                    htmlFor="activity-description"
                    error={descriptionError ?? undefined}
                >
                    <textarea
                        id="activity-description"
                        name="description"
                        rows={4}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        required
                    />
                </Field>
                <Field label="When it happened" htmlFor="activity-happened-at">
                    <input
                        id="activity-happened-at"
                        name="happened_at"
                        type="datetime-local"
                        value={happenedAt}
                        onChange={(event) => setHappenedAt(event.target.value)}
                    />
                </Field>
                <Field
                    label="Follow-up date"
                    hint="Optional. Shows on the dashboard until it is marked done."
                    htmlFor="activity-follow-up"
                >
                    <input
                        id="activity-follow-up"
                        name="follow_up_date"
                        type="date"
                        value={followUpDate}
                        onChange={(event) =>
                            setFollowUpDate(event.target.value)
                        }
                    />
                </Field>
                <div className="field-checkbox">
                    <label>
                        <input
                            type="checkbox"
                            name="done"
                            checked={done}
                            onChange={(event) => setDone(event.target.checked)}
                        />
                        Done
                    </label>
                </div>
                <div className="form-actions">
                    <button type="button" className="button" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="button button-primary"
                        disabled={saving}
                    >
                        {saving ? 'Saving…' : 'Save activity'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
