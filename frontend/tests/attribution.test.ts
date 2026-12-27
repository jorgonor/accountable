// Activity attribution formatter unit tests (docs/specs/auth.md).

import { describe, expect, test } from 'vitest';
import { formatActivityAttribution } from '../src/lib/attribution';

describe('formatActivityAttribution', () => {
    test('collapses to creator only when creator and updater are the same person', () => {
        expect(
            formatActivityAttribution({
                created_by_id: 1,
                updated_by_id: 1,
                created_by_email: 'alice@example.com',
                updated_by_email: 'alice@example.com',
            }),
        ).toBe('Created by alice@example.com');
    });

    test('shows both creator and updater when a different person updated it', () => {
        expect(
            formatActivityAttribution({
                created_by_id: 1,
                updated_by_id: 2,
                created_by_email: 'alice@example.com',
                updated_by_email: 'bob@example.com',
            }),
        ).toBe('Created by alice@example.com and updated by bob@example.com');
    });

    test('compares identity by id when present even if emails match case-differently', () => {
        expect(
            formatActivityAttribution({
                created_by_id: 1,
                updated_by_id: 1,
                created_by_email: 'Alice@example.com',
                updated_by_email: 'alice@example.com',
            }),
        ).toBe('Created by Alice@example.com');
    });

    test('compares email case-insensitively when ids are null', () => {
        expect(
            formatActivityAttribution({
                created_by_id: null,
                updated_by_id: null,
                created_by_email: 'Alice@example.com',
                updated_by_email: 'alice@example.com',
            }),
        ).toBe('Created by Alice@example.com');
    });

    test('omits missing segments gracefully for legacy rows with null attribution', () => {
        expect(
            formatActivityAttribution({
                created_by_id: null,
                updated_by_id: null,
                created_by_email: null,
                updated_by_email: null,
            }),
        ).toBe('');

        expect(
            formatActivityAttribution({
                created_by_id: 1,
                updated_by_id: null,
                created_by_email: 'alice@example.com',
                updated_by_email: null,
            }),
        ).toBe('Created by alice@example.com');

        expect(
            formatActivityAttribution({
                created_by_id: null,
                updated_by_id: 2,
                created_by_email: null,
                updated_by_email: 'bob@example.com',
            }),
        ).toBe('Updated by bob@example.com');
    });
});
