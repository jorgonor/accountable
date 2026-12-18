// Add/edit form for organizations.

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { Organization } from '../../types';
import { Modal } from '../Modal';
import { Field } from './Field';

interface OrganizationFormProps {
    open: boolean;
    organization: Organization | null;
    onClose: () => void;
    onSaved: (organization: Organization) => void;
}

export function OrganizationForm({
    open,
    organization,
    onClose,
    onSaved,
}: OrganizationFormProps) {
    const [name, setName] = useState('');
    const [website, setWebsite] = useState('');
    const [industry, setIndustry] = useState('');
    const [notes, setNotes] = useState('');
    const [nameError, setNameError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setName(organization?.name ?? '');
        setWebsite(organization?.website ?? '');
        setIndustry(organization?.industry ?? '');
        setNotes(organization?.notes ?? '');
        setNameError(null);
        setError(null);
        setSaving(false);
    }, [open, organization]);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (name.trim() === '') {
            setNameError('Name is required.');
            return;
        }
        setNameError(null);
        setError(null);
        setSaving(true);
        const payload = {
            name: name.trim(),
            website: website.trim() === '' ? null : website.trim(),
            industry: industry.trim() === '' ? null : industry.trim(),
            notes: notes.trim() === '' ? null : notes.trim(),
        };
        try {
            const saved = organization
                ? await api.organizations.update(organization.id, payload)
                : await api.organizations.create(payload);
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    }

    return (
        <Modal
            open={open}
            title={organization ? 'Edit organization' : 'Add organization'}
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} noValidate>
                {error && (
                    <p className="form-error" aria-live="polite">
                        {error}
                    </p>
                )}
                <Field
                    label="Name"
                    htmlFor="org-name"
                    error={nameError ?? undefined}
                >
                    <input
                        id="org-name"
                        name="name"
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="off"
                        required
                    />
                </Field>
                <Field label="Website" htmlFor="org-website">
                    <input
                        id="org-website"
                        name="website"
                        type="text"
                        inputMode="url"
                        value={website}
                        onChange={(event) => setWebsite(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                <Field label="Industry" htmlFor="org-industry">
                    <input
                        id="org-industry"
                        name="industry"
                        type="text"
                        value={industry}
                        onChange={(event) => setIndustry(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                <Field label="Notes" htmlFor="org-notes">
                    <textarea
                        id="org-notes"
                        name="notes"
                        rows={4}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                    />
                </Field>
                <div className="form-actions">
                    <button type="button" className="button" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="button button-primary"
                        disabled={saving}
                    >
                        {saving ? 'Saving…' : 'Save organization'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
