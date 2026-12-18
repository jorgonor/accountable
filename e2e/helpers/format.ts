// Formatting helpers for the e2e tests: expected strings are produced with the
// same Intl formatters the app uses (frontend/src/lib/format.ts), so assertions
// compare like for like.

const usdFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});
const numberFormatter = new Intl.NumberFormat('en-US');
const percentFormatter = new Intl.NumberFormat('en-US', {
    style: 'percent',
    maximumFractionDigits: 0,
});

// Deal values are stored as integer cents.
export function usd(cents: number): string {
    return usdFormatter.format(cents / 100);
}

export function number(value: number): string {
    return numberFormatter.format(value);
}

// A whole-number percent (e.g. 25 -> "25%").
export function percent(value: number): string {
    return percentFormatter.format(value / 100);
}

// Parses a rendered currency string back to cents ("$262,000.00" -> 26200000),
// so tests can compare figures numerically regardless of date boundaries.
export function parseCurrency(text: string): number {
    return Math.round(Number(text.replace(/[^0-9.-]/g, '')) * 100);
}

// "YYYY-MM-DD" for today, plus offsets in days (local dates).
export function dateString(daysFromToday = 0): string {
    const date = new Date();
    date.setDate(date.getDate() + daysFromToday);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

// "YYYY-MM" for the current month.
export function currentMonth(): string {
    return dateString().slice(0, 7);
}
