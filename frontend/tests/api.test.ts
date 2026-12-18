// API client tests: error responses expose the error and the fix/next step.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiError, api, errorMessage } from '../src/lib/api';
import { cleanupMocks, mockFetch } from './helpers';

afterEach(cleanupMocks);

describe('api client', () => {
    test('lists organizations', async () => {
        mockFetch({ 'GET /organizations': [{ id: 1, name: 'Acme Corp' }] });
        const orgs = await api.organizations.list();
        expect(orgs).toEqual([{ id: 1, name: 'Acme Corp' }]);
    });

    test('creates a contact with a JSON body', async () => {
        const fetchMock = mockFetch({
            'POST /contacts': { id: 9, name: 'New Person' },
        });
        const contact = await api.contacts.create({
            name: 'New Person',
            organization_id: 1,
        });
        expect(contact).toEqual({ id: 9, name: 'New Person' });
        const call = fetchMock.mock.calls[0];
        expect(String(call[0])).toBe('/api/contacts');
        expect((call[1] as RequestInit).method).toBe('POST');
        expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
            name: 'New Person',
            organization_id: 1,
        });
    });

    test('passes the status filter to the contacts endpoint', async () => {
        const fetchMock = mockFetch({ 'GET /contacts': [] });
        await api.contacts.list('lead');
        expect(String(fetchMock.mock.calls[0][0])).toBe(
            '/api/contacts?status=lead',
        );
    });

    test('passes activity filters', async () => {
        const fetchMock = mockFetch({ 'GET /activities': [] });
        await api.activities.list({ contact_id: 3 });
        expect(String(fetchMock.mock.calls[0][0])).toBe(
            '/api/activities?contact_id=3',
        );
    });

    test('throws ApiError with the error and fix from the response', async () => {
        mockFetch({
            'POST /deals': {
                status: 400,
                body: {
                    detail: {
                        error: 'value_cents must be an integer (cents)',
                        fix: 'Never use a float.',
                    },
                },
            },
        });
        await expect(
            api.deals.create({ name: 'X', organization_id: 1 }),
        ).rejects.toThrow(ApiError);
        try {
            await api.deals.create({ name: 'X', organization_id: 1 });
        } catch (err) {
            expect(err).toBeInstanceOf(ApiError);
            const apiError = err as ApiError;
            expect(apiError.message).toBe(
                'value_cents must be an integer (cents)',
            );
            expect(apiError.fix).toBe('Never use a float.');
            expect(apiError.status).toBe(400);
        }
    });

    test('error messages include the fix via errorMessage()', () => {
        const err = new ApiError(
            'Organization not found',
            404,
            'Check the ID and try again.',
        );
        expect(errorMessage(err)).toBe(
            'Organization not found Check the ID and try again.',
        );
    });

    test('network failures become an ApiError with a next step', async () => {
        vi.stubGlobal('fetch', async () => {
            throw new TypeError('fetch failed');
        });
        await expect(api.organizations.list()).rejects.toThrow(
            /Cannot reach the backend/,
        );
    });
});
