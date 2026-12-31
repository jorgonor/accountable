// Add/edit form for deals.
//
// Changing the stage sets the probability to that stage's default (a manually
// set probability is kept until the stage changes again, per docs/spec.md).

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../lib/api';
import {
    DEAL_STAGES,
    STAGE_DEFAULT_PROBABILITY,
    stageLabel,
} from '../../lib/constants';
import type {
    Contact,
    Currency,
    Deal,
    DealStage,
    ExchangeRate,
    Organization,
} from '../../types';
import { Modal } from '../Modal';
import { Field } from './Field';

interface DealFormProps {
    open: boolean;
    deal: Deal | null;
    organizations: Organization[];
    contacts: Contact[];
    defaultStage?: DealStage;
    defaultOrganizationId?: number | null;
    onClose: () => void;
    onSaved: (deal: Deal) => void;
}

// Starting form values when the form opens for an existing deal (or a blank
// form for a new deal). Kept separate so the effect above stays simple.
function initialFormValues(
    deal: Deal | null,
    defaultStage: DealStage | undefined,
    defaultOrganizationId: number | null | undefined,
): {
    name: string;
    organizationId: string;
    contactId: string;
    stage: DealStage;
    currency: Currency;
    value: string;
    probability: string;
    expectedCloseDate: string;
    actualCloseDate: string;
} {
    const stage = deal?.stage ?? defaultStage ?? 'new';
    if (!deal) {
        return {
            name: '',
            organizationId: defaultOrganizationId
                ? String(defaultOrganizationId)
                : '',
            contactId: '',
            stage,
            currency: 'USD',
            value: '',
            probability: String(STAGE_DEFAULT_PROBABILITY[stage]),
            expectedCloseDate: '',
            actualCloseDate: '',
        };
    }
    return {
        name: deal.name,
        organizationId: String(deal.organization_id),
        contactId:
            deal.contact_id !== null && deal.contact_id !== undefined
                ? String(deal.contact_id)
                : '',
        stage,
        currency: deal.currency ?? 'USD',
        value: String(deal.value_cents / 100),
        probability: String(deal.probability),
        expectedCloseDate: deal.expected_close_date ?? '',
        actualCloseDate: deal.actual_close_date ?? '',
    };
}

export function DealForm({
    open,
    deal,
    organizations,
    contacts,
    defaultStage,
    defaultOrganizationId,
    onClose,
    onSaved,
}: DealFormProps) {
    const [name, setName] = useState('');
    const [organizationId, setOrganizationId] = useState<string>('');
    const [contactId, setContactId] = useState<string>('');
    const [stage, setStage] = useState<DealStage>('new');
    const [currency, setCurrency] = useState<Currency>('USD');
    const [rates, setRates] = useState<ExchangeRate[] | null>(null);
    const [value, setValue] = useState('');
    const [probability, setProbability] = useState<string>('10');
    const [expectedCloseDate, setExpectedCloseDate] = useState('');
    const [actualCloseDate, setActualCloseDate] = useState('');
    const [nameError, setNameError] = useState<string | null>(null);
    const [organizationError, setOrganizationError] = useState<string | null>(
        null,
    );
    const [valueError, setValueError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        const values = initialFormValues(
            deal,
            defaultStage,
            defaultOrganizationId,
        );
        setName(values.name);
        setOrganizationId(values.organizationId);
        setContactId(values.contactId);
        setStage(values.stage);
        setCurrency(values.currency);
        setValue(values.value);
        setProbability(values.probability);
        setExpectedCloseDate(values.expectedCloseDate);
        setActualCloseDate(values.actualCloseDate);
        setNameError(null);
        setOrganizationError(null);
        setValueError(null);
        setError(null);
        setSaving(false);
    }, [open, deal, defaultStage, defaultOrganizationId]);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        api.exchangeRates
            .list()
            .then((r) => {
                if (!cancelled) setRates(r.rates);
            })
            .catch(() => {
                if (!cancelled) setRates(null);
            });
        return () => {
            cancelled = true;
        };
    }, [open]);

    const selectedOrg = organizations.find(
        (o) => String(o.id) === organizationId,
    );
    const currencyOptions = useMemo<Currency[]>(() => {
        const allowed = selectedOrg?.currencies ?? ['USD'];
        const rated = (c: Currency) => {
            if (c === 'USD') return true;
            if (!rates) return false;
            const r = rates.find((x) => x.currency === c);
            return !!r && r.rate !== null;
        };
        return allowed.filter(rated);
    }, [selectedOrg, rates]);

    useEffect(() => {
        if (currencyOptions.length > 0 && !currencyOptions.includes(currency)) {
            setCurrency(currencyOptions[0]);
        }
    }, [currencyOptions, currency]);

    // Main contact options follow the chosen organization.
    const contactOptions = useMemo(() => {
        if (organizationId === '') return contacts;
        return contacts.filter(
            (contact) => String(contact.organization_id) === organizationId,
        );
    }, [contacts, organizationId]);

    function handleStageChange(nextStage: DealStage) {
        setStage(nextStage);
        // A deal takes its new stage's probability when the stage changes.
        setProbability(String(STAGE_DEFAULT_PROBABILITY[nextStage]));
    }

    function handleOrganizationChange(nextId: string) {
        setOrganizationId(nextId);
        // Drop the main contact when it no longer belongs to the chosen organization.
        setContactId((current) => {
            if (current === '') return current;
            const contact = contacts.find(
                (option) => String(option.id) === current,
            );
            if (contact && contact.organization_id === Number(nextId))
                return current;
            return '';
        });
    }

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
            setOrganizationError('Choose the organization this deal is with.');
            valid = false;
        } else {
            setOrganizationError(null);
        }
        const dollars = value.trim() === '' ? 0 : Number(value);
        if (!Number.isFinite(dollars) || dollars < 0) {
            setValueError(`Value must be a positive amount in ${currency}.`);
            valid = false;
        } else {
            setValueError(null);
        }
        if (!valid) return;

        setError(null);
        setSaving(true);
        const payload = {
            name: name.trim(),
            organization_id: Number(organizationId),
            contact_id: contactId === '' ? null : Number(contactId),
            stage,
            currency,
            value_cents: Math.round(dollars * 100),
            probability: clampProbability(Number(probability)),
            expected_close_date:
                expectedCloseDate === '' ? null : expectedCloseDate,
            actual_close_date: actualCloseDate === '' ? null : actualCloseDate,
        };
        try {
            const saved = deal
                ? await api.deals.update(deal.id, payload)
                : await api.deals.create(payload);
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    }

    return (
        <Modal
            open={open}
            title={deal ? 'Edit deal' : 'Add deal'}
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
                    htmlFor="deal-name"
                    error={nameError ?? undefined}
                >
                    <input
                        id="deal-name"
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
                    htmlFor="deal-organization"
                    error={organizationError ?? undefined}
                >
                    <select
                        id="deal-organization"
                        name="organization_id"
                        value={organizationId}
                        onChange={(event) =>
                            handleOrganizationChange(event.target.value)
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
                <Field
                    label="Main contact"
                    htmlFor="deal-contact"
                    hint="Optional."
                >
                    <select
                        id="deal-contact"
                        name="contact_id"
                        value={contactId}
                        onChange={(event) => setContactId(event.target.value)}
                    >
                        <option value="">None</option>
                        {contactOptions.map((contact) => (
                            <option key={contact.id} value={contact.id}>
                                {contact.name}
                            </option>
                        ))}
                    </select>
                </Field>
                <div className="field-row">
                    <Field label="Stage" htmlFor="deal-stage">
                        <select
                            id="deal-stage"
                            name="stage"
                            value={stage}
                            onChange={(event) =>
                                handleStageChange(
                                    event.target.value as DealStage,
                                )
                            }
                        >
                            {DEAL_STAGES.map((option) => (
                                <option key={option} value={option}>
                                    {stageLabel(option)}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field
                        label="Probability of close"
                        htmlFor="deal-probability"
                    >
                        <input
                            id="deal-probability"
                            name="probability"
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={probability}
                            onChange={(event) =>
                                setProbability(event.target.value)
                            }
                        />
                    </Field>
                </div>
                <Field label="Currency" htmlFor="deal-currency">
                    <select
                        id="deal-currency"
                        name="currency"
                        value={currency}
                        onChange={(e) =>
                            setCurrency(e.target.value as Currency)
                        }
                    >
                        {currencyOptions.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                    {organizationId !== '' && currencyOptions.length === 0 && (
                        <p className="form-hint">
                            No currency is both allowed for this organization
                            and has an exchange rate. Add a rate on the Exchange
                            Rates page, or allow a currency for the
                            organization.
                        </p>
                    )}
                </Field>
                <Field
                    label={`Value (${currency})`}
                    htmlFor="deal-value"
                    error={valueError ?? undefined}
                    hint="For example 75000 for 75,000.00."
                >
                    <input
                        id="deal-value"
                        name="value"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                <div className="field-row">
                    <Field
                        label="Expected close date"
                        htmlFor="deal-expected-close"
                    >
                        <input
                            id="deal-expected-close"
                            name="expected_close_date"
                            type="date"
                            value={expectedCloseDate}
                            onChange={(event) =>
                                setExpectedCloseDate(event.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label="Actual close date"
                        htmlFor="deal-actual-close"
                    >
                        <input
                            id="deal-actual-close"
                            name="actual_close_date"
                            type="date"
                            value={actualCloseDate}
                            onChange={(event) =>
                                setActualCloseDate(event.target.value)
                            }
                        />
                    </Field>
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
                        {saving ? 'Saving…' : 'Save deal'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function clampProbability(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.min(100, Math.max(0, Math.round(value)));
}
