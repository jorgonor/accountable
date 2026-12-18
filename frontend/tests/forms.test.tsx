// Record form tests: validation, labels on controls, money conversion,
// and the stage-change probability semantics.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { OrganizationForm } from '../src/components/forms/OrganizationForm';
import { ContactForm } from '../src/components/forms/ContactForm';
import { DealForm } from '../src/components/forms/DealForm';
import { ActivityForm } from '../src/components/forms/ActivityForm';
import { cleanupMocks, mockFetch } from './helpers';
import type { Organization } from '../src/types';

afterEach(() => {
    cleanup();
    cleanupMocks();
});

const organizations: Organization[] = [
    {
        id: 1,
        name: 'Acme Corp',
        website: null,
        industry: null,
        notes: null,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
    },
];

describe('OrganizationForm', () => {
    test('requires a name', async () => {
        mockFetch({ 'POST /organizations': organizations[0] });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        expect(await screen.findByText('Name is required.')).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });

    test('saves a new organization', async () => {
        const fetchMock = mockFetch({
            'POST /organizations': {
                ...organizations[0],
                id: 2,
                name: 'Globex',
            },
        });
        const onSaved = vi.fn();
        render(
            <OrganizationForm
                open
                organization={null}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Globex' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: 'Save organization' }),
        );
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(String(fetchMock.mock.calls[0][0])).toBe('/api/organizations');
        expect(
            JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))
                .name,
        ).toBe('Globex');
    });
});

describe('ContactForm', () => {
    test('requires an organization', async () => {
        mockFetch({ 'POST /contacts': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <ContactForm
                open
                contact={null}
                organizations={organizations}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Dana Reed' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save contact' }));
        expect(
            await screen.findByText(
                'Choose the organization this contact belongs to.',
            ),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});

describe('DealForm', () => {
    test('changing the stage sets the probability to the stage default', () => {
        mockFetch({});
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={vi.fn()}
            />,
        );
        const stage = screen.getByLabelText('Stage') as HTMLSelectElement;
        const probability = screen.getByLabelText(
            'Probability of close',
        ) as HTMLInputElement;
        expect(probability.value).toBe('10'); // new
        fireEvent.change(stage, { target: { value: 'proposal' } });
        expect(probability.value).toBe('50');
        fireEvent.change(stage, { target: { value: 'negotiation' } });
        expect(probability.value).toBe('75');
        fireEvent.change(stage, { target: { value: 'won' } });
        expect(probability.value).toBe('100');
    });

    test('converts dollars to cents on save', async () => {
        const fetchMock = mockFetch({ 'POST /deals': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'New deal' },
        });
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        fireEvent.change(screen.getByLabelText('Value (US dollars)'), {
            target: { value: '1234.56' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        const body = JSON.parse(
            String((fetchMock.mock.calls[0][1] as RequestInit).body),
        );
        expect(body.value_cents).toBe(123456);
    });

    test('rejects a negative value', async () => {
        mockFetch({});
        const onSaved = vi.fn();
        render(
            <DealForm
                open
                deal={null}
                organizations={organizations}
                contacts={[]}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'New deal' },
        });
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '1' },
        });
        fireEvent.change(screen.getByLabelText('Value (US dollars)'), {
            target: { value: '-5' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
        expect(
            await screen.findByText(
                'Value must be a positive amount in US dollars.',
            ),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});

describe('ActivityForm', () => {
    test('requires a description', async () => {
        mockFetch({ 'POST /activities': { id: 1 } });
        const onSaved = vi.fn();
        render(
            <ActivityForm
                open
                activity={null}
                contactId={1}
                onClose={vi.fn()}
                onSaved={onSaved}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Save activity' }));
        expect(
            await screen.findByText('Description is required.'),
        ).toBeDefined();
        expect(onSaved).not.toHaveBeenCalled();
    });
});
