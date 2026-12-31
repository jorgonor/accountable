import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { formatDateTime, formatRate } from '../lib/format';
import { useResource } from '../lib/hooks';
import type { AuditEntry, Currency, ExchangeRatePreviewEntry } from '../types';
import { PageHeader } from '../components/PageHeader';
import { ErrorNotice } from '../components/ErrorNotice';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';

const ALL: Currency[] = ['USD', 'EUR', 'CHF', 'GBP'];
const PAGE_SIZE = 10;
const CURRENCY_NAMES: Record<Currency, string> = {
    USD: 'US dollar',
    EUR: 'Euro',
    CHF: 'Swiss franc',
    GBP: 'British pound',
};

// The preview change column is plain signed text (docs/specs/ui.md).
function formatChange(change: number): string {
    if (change > 0) return `+${formatRate(change)}`;
    if (change < 0) return `\u2212${formatRate(Math.abs(change))}`;
    return formatRate(0);
}

export function ExchangeRatesPage() {
    const ratesResource = useResource(() => api.exchangeRates.list(), []);
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [preview, setPreview] = useState<ExchangeRatePreviewEntry[] | null>(
        null,
    );
    const [ticked, setTicked] = useState<Set<Currency>>(new Set());
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [history, setHistory] = useState<AuditEntry[]>([]);
    const [historyTotal, setHistoryTotal] = useState(0);
    const [page, setPage] = useState(1);

    const loadHistory = useCallback(async (p: number) => {
        try {
            const result = await api.auditLog.list({
                entity_type: 'exchange_rate',
                page: p,
                per_page: PAGE_SIZE,
            });
            setHistory(result.entries);
            setHistoryTotal(result.total);
        } catch {
            setHistory([]);
            setHistoryTotal(0);
        }
    }, []);

    useEffect(() => {
        void loadHistory(page);
    }, [loadHistory, page]);

    const rates = ratesResource.data?.rates ?? [];
    const rateFor = (c: Currency) =>
        rates.find((r) => r.currency === c)?.rate ?? null;

    async function saveManual(currency: Currency) {
        const raw = drafts[currency] ?? '';
        const value = Number(raw);
        if (raw.trim() === '' || !Number.isFinite(value) || value <= 0) {
            setErrors((prev) => ({
                ...prev,
                [currency]: 'Enter a positive rate, for example 0.92.',
            }));
            return;
        }
        setErrors((prev) => ({ ...prev, [currency]: '' }));
        try {
            await api.exchangeRates.save(currency, value);
            setMessage(`Saved the ${currency} rate.`);
            ratesResource.reload();
            await loadHistory(page);
        } catch (err) {
            setErrors((prev) => ({ ...prev, [currency]: errorMessage(err) }));
        }
    }

    async function doPreview() {
        setFetchError(null);
        setMessage(null);
        try {
            const result = await api.exchangeRates.previewImport();
            setPreview(result.currencies);
            setTicked(new Set());
        } catch (err) {
            setPreview(null);
            setFetchError(
                `${errorMessage(err)} Your stored rates are unchanged. Try again later.`,
            );
        }
    }

    async function confirmImport() {
        if (!preview) return;
        const toSave: Partial<Record<Currency, number>> = {};
        for (const entry of preview) {
            if (ticked.has(entry.currency))
                toSave[entry.currency] = entry.fetched_rate;
        }
        if (Object.keys(toSave).length === 0) {
            setFetchError('Tick at least one currency to import.');
            return;
        }
        try {
            await api.exchangeRates.importRates(toSave);
            setPreview(null);
            setMessage('Imported the selected rates.');
            ratesResource.reload();
            await loadHistory(page);
        } catch (err) {
            setFetchError(errorMessage(err));
        }
    }

    function toggleTick(currency: Currency) {
        setTicked((prev) => {
            const next = new Set(prev);
            if (next.has(currency)) next.delete(currency);
            else next.add(currency);
            return next;
        });
    }

    const totalPages = Math.max(1, Math.ceil(historyTotal / PAGE_SIZE));

    return (
        <div className="page">
            <PageHeader
                title="Exchange Rates"
                subtitle="One shared rate set for dashboard and pipeline estimates. Rates cannot be removed once set."
                action={
                    <button
                        type="button"
                        className="button button-cerulean"
                        onClick={doPreview}
                    >
                        Preview Import
                    </button>
                }
            />
            {ratesResource.error && (
                <ErrorNotice message={ratesResource.error} />
            )}
            {message && (
                <p className="form-success" aria-live="polite">
                    {message}
                </p>
            )}
            {!preview && (
                <div aria-live="polite">
                    {fetchError && <p className="form-error">{fetchError}</p>}
                </div>
            )}

            <div className="table-panel">
                <div className="table-scroll">
                    <table className="rates-table">
                        <thead>
                            <tr>
                                <th scope="col">Currency</th>
                                <th scope="col">Rate (1 USD = X)</th>
                                <th scope="col">Set rate manually</th>
                                <th scope="col">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {ALL.map((currency) => {
                                const rate = rateFor(currency);
                                const isUsd = currency === 'USD';
                                return (
                                    <tr key={currency}>
                                        <td>
                                            <b>{currency}</b>
                                            <span className="rates-name">
                                                {CURRENCY_NAMES[currency]}
                                            </span>
                                        </td>
                                        <td className="mono">
                                            {rate === null ? (
                                                <span className="muted">
                                                    Not set
                                                </span>
                                            ) : (
                                                formatRate(rate)
                                            )}
                                        </td>
                                        <td>
                                            {isUsd ? (
                                                <span className="muted small">
                                                    1 (fixed)
                                                </span>
                                            ) : (
                                                <div className="rates-actions">
                                                    <input
                                                        id={`rate-${currency}`}
                                                        className="rate-input"
                                                        aria-label={`${currency} rate`}
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        placeholder="e.g. 0.92"
                                                        value={
                                                            drafts[currency] ??
                                                            ''
                                                        }
                                                        onChange={(e) =>
                                                            setDrafts(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [currency]:
                                                                        e.target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        className="button button-primary button-sm"
                                                        onClick={() =>
                                                            saveManual(currency)
                                                        }
                                                    >
                                                        Save {currency}
                                                    </button>
                                                    {errors[currency] && (
                                                        <span
                                                            className="field-error"
                                                            role="alert"
                                                        >
                                                            {errors[currency]}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            {rate === null ? (
                                                <Badge tone="raspberry">
                                                    No rate
                                                </Badge>
                                            ) : (
                                                <Badge tone="sea">Set</Badge>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <p className="attribution-link">
                Rates By{' '}
                <a
                    href="https://www.exchangerate-api.com"
                    target="_blank"
                    rel="noreferrer"
                    translate="no"
                >
                    Exchange Rate API
                </a>
                . Deals cannot be created in a currency until a rate is set.
            </p>

            <Modal
                open={preview !== null}
                title="Import Rates — Preview"
                onClose={() => setPreview(null)}
                wide
                footer={
                    <>
                        <button
                            type="button"
                            className="button"
                            onClick={() => setPreview(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="button button-primary"
                            onClick={confirmImport}
                        >
                            Confirm Import
                        </button>
                    </>
                }
            >
                {preview && (
                    <>
                        <p className="muted small">
                            Fetched from Exchange Rate API. Nothing is saved
                            until you confirm.{' '}
                            <Badge tone="cerulean">Preview</Badge>
                        </p>
                        <div aria-live="polite">
                            {fetchError && (
                                <p className="form-error">{fetchError}</p>
                            )}
                        </div>
                        <div className="table-scroll preview-scroll">
                            <table className="rates-table">
                                <thead>
                                    <tr>
                                        <th scope="col" className="checkcell">
                                            Import
                                        </th>
                                        <th scope="col">Currency</th>
                                        <th scope="col" className="num">
                                            Current (1 USD = X)
                                        </th>
                                        <th scope="col" className="num">
                                            Fetched
                                        </th>
                                        <th scope="col" className="num">
                                            Change
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.map((entry) => (
                                        <tr key={entry.currency}>
                                            <td className="checkcell">
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Import ${entry.currency}`}
                                                    checked={ticked.has(
                                                        entry.currency,
                                                    )}
                                                    onChange={() =>
                                                        toggleTick(
                                                            entry.currency,
                                                        )
                                                    }
                                                />
                                            </td>
                                            <td>
                                                <b>{entry.currency}</b>
                                            </td>
                                            <td className="num">
                                                {entry.current_rate === null ? (
                                                    <span className="muted">
                                                        Not set
                                                    </span>
                                                ) : (
                                                    formatRate(
                                                        entry.current_rate,
                                                    )
                                                )}
                                            </td>
                                            <td className="num">
                                                <span className="fetched-rate">
                                                    {formatRate(
                                                        entry.fetched_rate,
                                                    )}
                                                </span>
                                            </td>
                                            <td className="num">
                                                {entry.change === null
                                                    ? entry.current_rate ===
                                                      null
                                                        ? 'New'
                                                        : '—'
                                                    : formatChange(
                                                          entry.change,
                                                      )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="table-hint">
                            {ticked.size} of {preview.length} currencies
                            selected. Unselected currencies keep their current
                            rates. Unapproved previews are not saved and are not
                            written to the rate history.
                        </p>
                        <p className="attribution-link">
                            Rates By{' '}
                            <a
                                href="https://www.exchangerate-api.com"
                                target="_blank"
                                rel="noreferrer"
                                translate="no"
                            >
                                Exchange Rate API
                            </a>
                        </p>
                    </>
                )}
            </Modal>

            <section aria-labelledby="history-heading" className="card">
                <h2 id="history-heading" className="panel-title">
                    Rate History
                </h2>
                <div className="table-panel">
                    <div className="table-scroll preview-scroll">
                        <table className="rates-table audit-history-table">
                            <thead>
                                <tr>
                                    <th scope="col">When</th>
                                    <th scope="col">Who</th>
                                    <th scope="col">Currency</th>
                                    <th scope="col" className="num">
                                        Previous
                                    </th>
                                    <th scope="col" className="num">
                                        New
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((entry) => (
                                    <tr key={entry.id}>
                                        <td className="mono small muted">
                                            {formatDateTime(entry.created_at)}
                                        </td>
                                        <td>{entry.actor_email ?? '—'}</td>
                                        <td>
                                            <b>{entry.entity_ref}</b>
                                        </td>
                                        <td className="num">
                                            {entry.previous_value === null ||
                                            entry.previous_value === ''
                                                ? '— none —'
                                                : entry.previous_value}
                                        </td>
                                        <td className="num">
                                            {entry.new_value ?? '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {history.length === 0 && (
                        <p className="muted history-empty">
                            No rate changes yet.
                        </p>
                    )}
                    <div className="pagination">
                        <button
                            type="button"
                            className="button button-sm"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                            Previous
                        </button>
                        <span>
                            Page {page} of {totalPages}
                        </span>
                        <button
                            type="button"
                            className="button button-sm"
                            disabled={page >= totalPages}
                            onClick={() =>
                                setPage((p) => Math.min(totalPages, p + 1))
                            }
                        >
                            Next
                        </button>
                    </div>
                </div>
                <p className="table-hint">
                    History is read-only. It shows who last updated each rate;
                    conversion always uses the current rates above.
                </p>
            </section>
        </div>
    );
}
