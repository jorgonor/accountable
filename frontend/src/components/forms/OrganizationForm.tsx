// Add/edit form for organizations.

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../lib/api';
import { CURRENCIES } from '../../lib/constants';
import type { Currency, Organization } from '../../types';
import { Modal } from '../Modal';
import { Field } from './Field';

interface OrganizationFormProps {
    open: boolean;
    organization: Organization | null;
    onClose: () => void;
    onSaved: (organization: Organization) => void;
}

function loadBankForEdit(
    orgId: number,
    apply: (value: string) => void,
): () => void {
    let cancelled = false;
    api.organizations
        .revealBankDetails(orgId)
        .then((r) => {
            if (!cancelled) apply(r.bank_details ?? '');
        })
        .catch(() => {
            // Normal payloads carry only the masked value; if the reveal
            // read is unavailable the field starts empty.
        });
    return () => {
        cancelled = true;
    };
}

function CurrencyCheckboxGroup({
    selected,
    error,
    onToggle,
}: {
    selected: Currency[];
    error: string | null;
    onToggle: (c: Currency) => void;
}) {
    return (
        <fieldset className="currency-checkbox-group">
            <legend>Allowed currencies</legend>
            <div className="currency-options">
                {CURRENCIES.map((currency) => {
                    const checked = selected.includes(currency);
                    return (
                        <label
                            key={currency}
                            className={`currency-option${checked ? '' : ' off'}`}
                        >
                            <input
                                type="checkbox"
                                name="currencies"
                                value={currency}
                                checked={checked}
                                onChange={() => onToggle(currency)}
                            />{' '}
                            {currency}
                        </label>
                    );
                })}
            </div>
            <p className="field-hint">
                Select at least one currency. A currency cannot be removed while
                a deal uses it.
            </p>
            {error && (
                <p className="form-error" role="alert">
                    {error}
                </p>
            )}
        </fieldset>
    );
}

function orgPayload(values: {
    name: string;
    website: string;
    industry: string;
    notes: string;
    businessAddress: string;
    bankDetails: string;
    currencies: Currency[];
}) {
    const blank = (v: string) => (v.trim() === '' ? null : v.trim());
    return {
        name: values.name.trim(),
        website: blank(values.website),
        industry: blank(values.industry),
        notes: blank(values.notes),
        business_address: blank(values.businessAddress),
        bank_details: blank(values.bankDetails),
        currencies: values.currencies,
    };
}

function applyOrganization(
    organization: Organization | null,
    s: {
        setName: (v: string) => void;
        setWebsite: (v: string) => void;
        setIndustry: (v: string) => void;
        setNotes: (v: string) => void;
        setBusinessAddress: (v: string) => void;
        setBankDetails: (v: string) => void;
        setCurrencies: (v: Currency[]) => void;
        setCurrencyError: (v: string | null) => void;
        setNameError: (v: string | null) => void;
        setError: (v: string | null) => void;
        setSaving: (v: boolean) => void;
    },
) {
    s.setName(organization?.name ?? '');
    s.setWebsite(organization?.website ?? '');
    s.setIndustry(organization?.industry ?? '');
    s.setNotes(organization?.notes ?? '');
    s.setBusinessAddress(organization?.business_address ?? '');
    s.setBankDetails('');
    s.setCurrencies(
        organization?.currencies && organization.currencies.length > 0
            ? organization.currencies
            : ['USD'],
    );
    s.setCurrencyError(null);
    s.setNameError(null);
    s.setError(null);
    s.setSaving(false);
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
    const [businessAddress, setBusinessAddress] = useState('');
    const [bankDetails, setBankDetails] = useState('');
    const [currencies, setCurrencies] = useState<Currency[]>(['USD']);
    const [currencyError, setCurrencyError] = useState<string | null>(null);
    const [nameError, setNameError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        applyOrganization(organization, {
            setName,
            setWebsite,
            setIndustry,
            setNotes,
            setBusinessAddress,
            setBankDetails,
            setCurrencies,
            setCurrencyError,
            setNameError,
            setError,
            setSaving,
        });
        if (organization) {
            return loadBankForEdit(organization.id, setBankDetails);
        }
    }, [open, organization]);

    function toggleCurrency(currency: Currency) {
        setCurrencies((prev) =>
            prev.includes(currency)
                ? prev.filter((c) => c !== currency)
                : [...prev, currency],
        );
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (currencies.length === 0) {
            setCurrencyError('Tick at least one currency.');
            return;
        }
        setCurrencyError(null);
        if (name.trim() === '') {
            setNameError('Name is required.');
            return;
        }
        setNameError(null);
        setError(null);
        setSaving(true);
        const payload = orgPayload({
            name,
            website,
            industry,
            notes,
            businessAddress,
            bankDetails,
            currencies,
        });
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
                <Field label="Business address" htmlFor="org-business-address">
                    <textarea
                        id="org-business-address"
                        name="business_address"
                        rows={3}
                        value={businessAddress}
                        onChange={(event) =>
                            setBusinessAddress(event.target.value)
                        }
                    />
                </Field>
                <Field
                    label="Bank details"
                    htmlFor="org-bank-details"
                    hint="Bank details are shown masked outside this form. They are revealed by a secure call when you open this form."
                >
                    <textarea
                        id="org-bank-details"
                        name="bank_details"
                        rows={3}
                        value={bankDetails}
                        onChange={(event) => setBankDetails(event.target.value)}
                    />
                </Field>
                <CurrencyCheckboxGroup
                    selected={currencies}
                    error={currencyError}
                    onToggle={toggleCurrency}
                />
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
