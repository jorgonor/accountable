// Formatting helpers. All number and date formatting goes through Intl so
// formats are not hardcoded (docs/spec.md section 2.7).

const LOCALE = 'en-US';

const currencyFormatters = new Map<string, Intl.NumberFormat>();
let numberFormatter: Intl.NumberFormat | null = null;
let percentFormatter: Intl.NumberFormat | null = null;
let dateFormatter: Intl.DateTimeFormat | null = null;
let dateTimeFormatter: Intl.DateTimeFormat | null = null;

// Deal values are stored as integer minor units of the deal/display currency.
export function formatCurrency(
    cents: number,
    currency: string = 'USD',
): string {
    let formatter = currencyFormatters.get(currency);
    if (!formatter) {
        formatter = new Intl.NumberFormat(LOCALE, {
            style: 'currency',
            currency,
            maximumFractionDigits: 2,
        });
        currencyFormatters.set(currency, formatter);
    }
    return formatter.format(cents / 100);
}

export function formatRate(rate: number | null | undefined): string {
    if (rate === null || rate === undefined) return 'Not set';
    return new Intl.NumberFormat(LOCALE, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 6,
    }).format(rate);
}

export function formatNumber(value: number): string {
    numberFormatter ??= new Intl.NumberFormat(LOCALE);
    return numberFormatter.format(value);
}

// percent is a whole number 0-100 (e.g. 50 -> "50%").
export function formatPercent(percent: number): string {
    percentFormatter ??= new Intl.NumberFormat(LOCALE, {
        style: 'percent',
        maximumFractionDigits: 0,
    });
    return percentFormatter.format(percent / 100);
}

// Date-only strings ("YYYY-MM-DD") must not be shifted by the local timezone,
// so parse them as local calendar dates rather than UTC instants.
function parseDate(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
        return new Date(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3]),
        );
    }
    return new Date(value);
}

export function formatDate(value: string): string {
    dateFormatter ??= new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' });
    return dateFormatter.format(parseDate(value));
}

export function formatDateTime(value: string): string {
    dateTimeFormatter ??= new Intl.DateTimeFormat(LOCALE, {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
    return dateTimeFormatter.format(parseDate(value));
}

// Today as a local "YYYY-MM-DD" string, for date comparisons (e.g. late deals).
export function todayString(): string {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
}

// Current local time as "YYYY-MM-DDTHH:MM" for datetime-local inputs.
export function nowDatetimeLocal(): string {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
        now.getHours(),
    )}:${pad(now.getMinutes())}`;
}
