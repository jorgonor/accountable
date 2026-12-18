// Formatting tests: money via Intl.NumberFormat, dates via Intl.DateTimeFormat.

import { describe, expect, test } from 'vitest';
import {
    formatDate,
    formatCurrency,
    formatDateTime,
    formatNumber,
    formatPercent,
    todayString,
} from '../src/lib/format';

describe('formatCurrency', () => {
    test('formats cents as US dollars with currency', () => {
        expect(formatCurrency(1234567)).toBe('$12,345.67');
    });

    test('formats zero', () => {
        expect(formatCurrency(0)).toBe('$0.00');
    });

    test('formats whole dollars', () => {
        expect(formatCurrency(7500000)).toBe('$75,000.00');
    });

    test('formats small amounts', () => {
        expect(formatCurrency(100)).toBe('$1.00');
        expect(formatCurrency(50)).toBe('$0.50');
    });
});

describe('formatNumber', () => {
    test('groups thousands', () => {
        expect(formatNumber(1234567)).toBe('1,234,567');
    });

    test('formats zero', () => {
        expect(formatNumber(0)).toBe('0');
    });
});

describe('formatPercent', () => {
    test('formats whole percentages', () => {
        expect(formatPercent(50)).toBe('50%');
        expect(formatPercent(0)).toBe('0%');
        expect(formatPercent(100)).toBe('100%');
    });
});

describe('formatDate', () => {
    test('formats a date-only string without timezone drift', () => {
        expect(formatDate('2026-12-13')).toBe('Dec 13, 2026');
    });

    test('formats another date', () => {
        expect(formatDate('2026-01-05')).toBe('Jan 5, 2026');
    });
});

describe('formatDateTime', () => {
    test('formats date and time from an ISO string', () => {
        const formatted = formatDateTime('2026-12-13T14:30:00');
        expect(formatted).toContain('Dec 13, 2026');
        expect(formatted).toContain('2:30');
    });
});

describe('todayString', () => {
    test('returns a local YYYY-MM-DD string', () => {
        expect(todayString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const now = new Date();
        expect(todayString().startsWith(String(now.getFullYear()))).toBe(true);
    });
});
