// Add/edit form for contacts.

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../lib/api';
import { CONTACT_STATUSES, statusLabel } from '../../lib/constants';
import type { Contact, ContactStatus, Organization } from '../../types';
import { Modal } from '../Modal';
import { Field } from './Field';

interface ContactFormProps {
    open: boolean;
    contact: Contact | null;
    organizations: Organization[];
    defaultOrganizationId?: number | null;
    onClose: () => void;
    onSaved: (contact: Contact) => void;
}

export function ContactForm({
    open,
    contact,
    organizations,
    defaultOrganizationId,
    onClose,
    onSaved,
}: ContactFormProps) {
    const [name, setName] = useState('');
    const [organizationId, setOrganizationId] = useState<string>('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [jobTitle, setJobTitle] = useState('');
    const [status, setStatus] = useState<ContactStatus>('lead');
    const [nameError, setNameError] = useState<string | null>(null);
    const [organizationError, setOrganizationError] = useState<string | null>(
        null,
    );
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setName(contact?.name ?? '');
        setOrganizationId(
            contact
                ? String(contact.organization_id)
                : defaultOrganizationId
                  ? String(defaultOrganizationId)
                  : '',
        );
        setEmail(contact?.email ?? '');
        setPhone(contact?.phone ?? '');
        setJobTitle(contact?.job_title ?? '');
        setStatus(contact?.status ?? 'lead');
        setNameError(null);
        setOrganizationError(null);
        setError(null);
        setSaving(false);
    }, [open, contact, defaultOrganizationId]);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        let valid = true;
        if (name.trim() === '') {
            setNameError('Name is required.');
            valid = false;
        } else {
            setNameError(null);
        }
        if (organizationId === '') {
            setOrganizationError(
                'Choose the organization this contact belongs to.',
            );
            valid = false;
        } else {
            setOrganizationError(null);
        }
        if (!valid) return;

        setError(null);
        setSaving(true);
        const payload = {
            name: name.trim(),
            organization_id: Number(organizationId),
            email: email.trim() === '' ? null : email.trim(),
            phone: phone.trim() === '' ? null : phone.trim(),
            job_title: jobTitle.trim() === '' ? null : jobTitle.trim(),
            status,
        };
        try {
            const saved = contact
                ? await api.contacts.update(contact.id, payload)
                : await api.contacts.create(payload);
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    }

    return (
        <Modal
            open={open}
            title={contact ? 'Edit contact' : 'Add contact'}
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
                    htmlFor="contact-name"
                    error={nameError ?? undefined}
                >
                    <input
                        id="contact-name"
                        name="name"
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="off"
                        required
                    />
                </Field>
                <Field
                    label="Organization"
                    htmlFor="contact-organization"
                    error={organizationError ?? undefined}
                >
                    <select
                        id="contact-organization"
                        name="organization_id"
                        value={organizationId}
                        onChange={(event) =>
                            setOrganizationId(event.target.value)
                        }
                        required
                    >
                        <option value="">Choose an organization</option>
                        {organizations.map((organization) => (
                            <option
                                key={organization.id}
                                value={organization.id}
                            >
                                {organization.name}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Email" htmlFor="contact-email">
                    <input
                        id="contact-email"
                        name="email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                    />
                </Field>
                <Field label="Phone" htmlFor="contact-phone">
                    <input
                        id="contact-phone"
                        name="phone"
                        type="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                <Field label="Job title" htmlFor="contact-job-title">
                    <input
                        id="contact-job-title"
                        name="job_title"
                        type="text"
                        value={jobTitle}
                        onChange={(event) => setJobTitle(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                <Field label="Status" htmlFor="contact-status">
                    <select
                        id="contact-status"
                        name="status"
                        value={status}
                        onChange={(event) =>
                            setStatus(event.target.value as ContactStatus)
                        }
                    >
                        {CONTACT_STATUSES.map((option) => (
                            <option key={option} value={option}>
                                {statusLabel(option)}
                            </option>
                        ))}
                    </select>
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
                        {saving ? 'Saving…' : 'Save contact'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
