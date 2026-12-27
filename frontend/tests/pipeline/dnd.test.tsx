// Pipeline drag-and-drop unit tests (T4).
//
// Covers: drag between columns (stage + probability prompt), drag within a
// column (position reindex), card dropped anywhere stays after reindex, the
// drop index being honoured exactly (no stale hover state), the Add-deal
// form's main-contact list following the chosen organization, board/column
// totals updating immediately, add-deal-in-column starting at that stage, the
// “next stage” right-arrow button, and late deals standing out.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { PipelineBoard } from '../../src/components/pipeline/PipelineBoard';
import { cleanupMocks, mockFetch } from '../helpers';
import type { Contact, Deal } from '../../src/types';

function deal(overrides: Partial<Deal>): Deal {
    return {
        id: 0,
        organization_id: 1,
        contact_id: null,
        name: 'Deal',
        stage: 'new',
        value_cents: 100000, // $1,000.00
        probability: 10,
        expected_close_date: null,
        actual_close_date: null,
        position: 1,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...overrides,
    };
}

function columns(stageDeals: Record<string, Deal[]>) {
    return {
        columns: [
            { stage: 'new', deals: stageDeals.new ?? [] },
            { stage: 'qualified', deals: stageDeals.qualified ?? [] },
            { stage: 'proposal', deals: stageDeals.proposal ?? [] },
            { stage: 'negotiation', deals: stageDeals.negotiation ?? [] },
            { stage: 'won', deals: stageDeals.won ?? [] },
            { stage: 'lost', deals: stageDeals.lost ?? [] },
        ],
    };
}

const org = {
    id: 1,
    name: 'Acme Corp',
    website: null,
    industry: null,
    notes: null,
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
    deleted_at: null,
};

function contact(overrides: Partial<Contact>): Contact {
    return {
        id: 0,
        organization_id: 1,
        name: 'Contact',
        email: null,
        phone: null,
        job_title: null,
        status: 'lead',
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...overrides,
    };
}

function optionValues(select: HTMLSelectElement): string[] {
    return Array.from(select.options).map((option) => option.value);
}

function getDealIds(body: unknown): number[] {
    const cols = (
        body as { columns?: Array<{ deals?: Array<{ id: number }> }> } | null
    )?.columns;
    if (!cols) return [];
    const ids: number[] = [];
    for (const c of cols) {
        for (const d of c.deals ?? []) {
            if (d && typeof d.id === 'number') {
                ids.push(d.id);
            }
        }
    }
    return ids;
}

async function renderBoard(
    pipelineBody: unknown,
    extraRoutes: Record<string, unknown> = {},
) {
    const fetchMock = mockFetch({
        'GET /pipeline': pipelineBody,
        'GET /organizations': [org],
        ...extraRoutes,
    });
    render(<PipelineBoard />);
    // Wait for the board to load, then for all deal cards to be populated into
    // state (columns render empty before setColumns runs).
    await waitFor(() => screen.getByTestId('pipeline-column-new'));
    const dealIds = getDealIds(pipelineBody);
    for (const id of dealIds) {
        await waitFor(() => screen.getByTestId(`deal-card-${id}`));
    }
    return fetchMock;
}

function card(dealId: number) {
    return screen.getByTestId(`deal-card-${dealId}`) as HTMLElement;
}

function cardInColumn(dealId: number, stage: string) {
    return screen
        .getByTestId(`pipeline-column-${stage}`)
        .querySelector<HTMLElement>(`[data-testid="deal-card-${dealId}"]`);
}

function cardNamesInColumn(stage: string): string[] {
    const container = screen.getByTestId(`pipeline-column-deals-${stage}`);
    return Array.from(
        container.querySelectorAll<HTMLElement>('[data-testid^="deal-card-"]'),
    ).map((el) => el.querySelector('.pipeline-card-name')!.textContent!);
}

function patchBodyFor(fetchMock: ReturnType<typeof mockFetch>, dealId: number) {
    const call = fetchMock.mock.calls.find((c) =>
        String(c[0]).endsWith(`/deals/${dealId}`),
    );
    return JSON.parse(String((call?.[1] as { body?: unknown })?.body));
}

describe('pipeline board', () => {
    afterEach(() => {
        cleanup();
        cleanupMocks();
    });

    test('renders one column per stage with deal cards', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new' });
        const b = deal({ id: 2, name: 'B', stage: 'qualified' });
        await renderBoard(columns({ new: [a], qualified: [b] }));

        for (const stage of [
            'new',
            'qualified',
            'proposal',
            'negotiation',
            'won',
            'lost',
        ] as const) {
            expect(
                screen.getByTestId(`pipeline-column-${stage}`),
            ).toBeDefined();
        }
        expect(screen.getByTestId('deal-card-1')).toBeDefined();
        expect(screen.getByTestId('deal-card-2')).toBeDefined();
        expect(
            screen.getAllByText(/board total value/i).length,
        ).toBeGreaterThan(0);
        expect(screen.getAllByText(/expected revenue/i).length).toBeGreaterThan(
            0,
        );
    });

    test('dragging between columns changes stage and prompts for probability', async () => {
        const a = deal({
            id: 1,
            name: 'A',
            stage: 'new',
            value_cents: 100000,
            probability: 10,
        });
        const prompt = vi.spyOn(window, 'prompt').mockReturnValue('60');
        const fetchMock = await renderBoard(columns({ new: [a] }), {
            'PATCH /deals/1': {
                ...a,
                stage: 'qualified',
                probability: 60,
                position: 1,
            },
        });

        fireEvent.dragStart(card(1));
        fireEvent.dragOver(
            screen.getByTestId('pipeline-column-deals-qualified'),
        );
        fireEvent.drop(screen.getByTestId('pipeline-column-deals-qualified'));

        expect(prompt).toHaveBeenCalled();
        const call = String(prompt.mock.calls[0][0]);
        expect(call).toContain('Qualified');
        expect(call).toContain(
            'Moving from probability 10 to stage default 25',
        );
        expect(String(prompt.mock.calls[0][1])).toBe('25');

        await waitFor(() =>
            expect(
                screen.getByTestId('deal-card-1').getAttribute('data-stage'),
            ).toBe('qualified'),
        );
        await waitFor(() =>
            expect(cardInColumn(1, 'qualified')).not.toBeNull(),
        );

        const body = patchBodyFor(fetchMock, 1);
        expect(body.stage).toBe('qualified');
        expect(body.probability).toBe(60);
        expect(typeof body.position).toBe('number');
    });

    test('dragging within a column reorders and the card stays where dropped', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', position: 1 });
        const b = deal({ id: 2, name: 'B', stage: 'new', position: 2 });
        const fetchMock = await renderBoard(columns({ new: [a, b] }), {
            'PATCH /deals/2': { ...b, position: 1 },
        });

        // Drag B and drop it on A → B moves before A.
        fireEvent.dragStart(card(2));
        fireEvent.dragOver(card(1));
        fireEvent.drop(card(1));

        await waitFor(() =>
            expect(cardNamesInColumn('new')).toEqual(['B', 'A']),
        );

        const body = patchBodyFor(fetchMock, 2);
        expect(body.position).toBe(1);
        expect(body.stage).toBe('new');
    });

    test('card dropped back in its own column at a different position stays after reindex', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', position: 1 });
        const b = deal({ id: 2, name: 'B', stage: 'new', position: 2 });
        const c = deal({ id: 3, name: 'C', stage: 'new', position: 3 });
        const fetchMock = await renderBoard(columns({ new: [a, b, c] }), {
            'PATCH /deals/3': { ...c, position: 1 },
        });

        // Drag C and drop it on A → C moves to the top of the same column.
        fireEvent.dragStart(card(3));
        fireEvent.dragOver(card(1));
        fireEvent.drop(card(1));

        await waitFor(() =>
            expect(cardNamesInColumn('new')).toEqual(['C', 'A', 'B']),
        );

        const body = patchBodyFor(fetchMock, 3);
        expect(body.position).toBe(1);
    });

    test('a drop on a card uses the drop index, not stale hover state', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', position: 1 });
        const b = deal({ id: 2, name: 'B', stage: 'new', position: 2 });
        const c = deal({ id: 3, name: 'C', stage: 'new', position: 3 });
        const fetchMock = await renderBoard(columns({ new: [a, b, c] }), {
            'PATCH /deals/3': { ...c, position: 1 },
        });

        // Drag C and drop it straight onto A, with no intervening dragOver: the
        // drop must honour the index it was given (previously the board read the
        // previous render's hover state and appended C to the end instead).
        fireEvent.dragStart(card(3));
        fireEvent.drop(card(1));

        await waitFor(() =>
            expect(cardNamesInColumn('new')).toEqual(['C', 'A', 'B']),
        );
        expect(patchBodyFor(fetchMock, 3).position).toBe(1);
    });

    test('dropping on a column background appends the card to the end', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', probability: 10 });
        const x = deal({
            id: 9,
            name: 'X',
            stage: 'qualified',
            probability: 25,
        });
        vi.spyOn(window, 'prompt').mockReturnValue('25');
        const fetchMock = await renderBoard(
            columns({ new: [a], qualified: [x] }),
            {
                'PATCH /deals/1': { ...a, stage: 'qualified', position: 2 },
            },
        );

        fireEvent.dragStart(card(1));
        fireEvent.drop(screen.getByTestId('pipeline-column-deals-qualified'));

        await waitFor(() =>
            expect(cardNamesInColumn('qualified')).toEqual(['X', 'A']),
        );
        expect(patchBodyFor(fetchMock, 1).position).toBe(2);
    });

    test('dropping on the separator between cards inserts between them', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', position: 1 });
        const b = deal({ id: 2, name: 'B', stage: 'new', position: 2 });
        const c = deal({ id: 3, name: 'C', stage: 'new', position: 3 });
        const fetchMock = await renderBoard(columns({ new: [a, b, c] }), {
            'PATCH /deals/3': { ...c, position: 2 },
        });

        // One separator before the first card, between each pair, and after
        // the last card.
        for (const index of [0, 1, 2, 3]) {
            expect(
                screen.getByTestId(`pipeline-drop-separator-new-${index}`),
            ).toBeDefined();
        }

        // Drag C onto the separator between A and B: it lands between them,
        // not before A (as a drop on A would) and not at the column end (as
        // a drop on the column background would).
        fireEvent.dragStart(card(3));
        fireEvent.dragOver(screen.getByTestId('pipeline-drop-separator-new-1'));
        fireEvent.drop(screen.getByTestId('pipeline-drop-separator-new-1'));

        await waitFor(() =>
            expect(cardNamesInColumn('new')).toEqual(['A', 'C', 'B']),
        );
        expect(patchBodyFor(fetchMock, 3).position).toBe(2);
        expect(patchBodyFor(fetchMock, 3).stage).toBe('new');
    });

    test('dropping on the separator between cards in another column inserts there', async () => {
        const a = deal({
            id: 1,
            name: 'A',
            stage: 'new',
            probability: 10,
        });
        const x = deal({
            id: 8,
            name: 'X',
            stage: 'qualified',
            probability: 25,
        });
        const y = deal({
            id: 9,
            name: 'Y',
            stage: 'qualified',
            probability: 25,
        });
        vi.spyOn(window, 'prompt').mockReturnValue('25');
        const fetchMock = await renderBoard(
            columns({ new: [a], qualified: [x, y] }),
            {
                'PATCH /deals/1': {
                    ...a,
                    stage: 'qualified',
                    position: 2,
                },
            },
        );

        // Separator 1 in Qualified is between X and Y.
        fireEvent.dragStart(card(1));
        fireEvent.dragOver(
            screen.getByTestId('pipeline-drop-separator-qualified-1'),
        );
        fireEvent.drop(
            screen.getByTestId('pipeline-drop-separator-qualified-1'),
        );

        await waitFor(() =>
            expect(cardNamesInColumn('qualified')).toEqual(['X', 'A', 'Y']),
        );
        const body = patchBodyFor(fetchMock, 1);
        expect(body.stage).toBe('qualified');
        expect(body.position).toBe(2);
    });

    test('dropping on the last separator appends to the end of the column', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', position: 1 });
        const b = deal({ id: 2, name: 'B', stage: 'new', position: 2 });
        const c = deal({ id: 3, name: 'C', stage: 'new', position: 3 });
        const fetchMock = await renderBoard(columns({ new: [a, b, c] }), {
            'PATCH /deals/1': { ...a, position: 3 },
        });

        fireEvent.dragStart(card(1));
        fireEvent.drop(screen.getByTestId('pipeline-drop-separator-new-3'));

        await waitFor(() =>
            expect(cardNamesInColumn('new')).toEqual(['B', 'C', 'A']),
        );
        expect(patchBodyFor(fetchMock, 1).position).toBe(3);
    });

    test('the add-deal form lists main contacts for the chosen organization', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new' });
        const org2 = { ...org, id: 2, name: 'Globex' };
        const contactAtAcme = contact({
            id: 11,
            organization_id: 1,
            name: 'Ada at Acme',
        });
        const contactAtGlobex = contact({
            id: 12,
            organization_id: 2,
            name: 'Bo at Globex',
        });
        await renderBoard(columns({ new: [a] }), {
            'GET /contacts': [contactAtAcme, contactAtGlobex],
            'GET /organizations': [org, org2],
        });

        fireEvent.click(
            screen.getByRole('button', { name: /Add a new deal to new/i }),
        );

        const contactSelect = screen.getByLabelText(
            'Main contact',
        ) as HTMLSelectElement;
        // The form starts at the first organization: its contact is listed and
        // the other organization's contact is not.
        expect(optionValues(contactSelect)).toContain('11');
        expect(optionValues(contactSelect)).not.toContain('12');

        // Choosing another organization swaps the main-contact list.
        fireEvent.change(screen.getByLabelText('Organization'), {
            target: { value: '2' },
        });
        expect(optionValues(contactSelect)).toContain('12');
        expect(optionValues(contactSelect)).not.toContain('11');
    });

    test('board and column totals update immediately on move', async () => {
        const a = deal({
            id: 1,
            name: 'A',
            stage: 'new',
            value_cents: 100000,
            probability: 10,
        });
        vi.spyOn(window, 'prompt').mockReturnValue('50');
        const fetchMock = await renderBoard(columns({ new: [a] }), {
            'PATCH /deals/1': {
                ...a,
                stage: 'qualified',
                probability: 50,
                position: 1,
            },
        });

        fireEvent.dragStart(card(1));
        fireEvent.dragOver(
            screen.getByTestId('pipeline-column-deals-qualified'),
        );
        fireEvent.drop(screen.getByTestId('pipeline-column-deals-qualified'));

        // $1,000.00 x 50% = $500.00 expected revenue in the qualified column / board.
        await waitFor(() =>
            expect(screen.getAllByText('$500.00').length).toBeGreaterThan(0),
        );

        const body = patchBodyFor(fetchMock, 1);
        expect(body.stage).toBe('qualified');
        expect(body.probability).toBe(50);
    });

    test('deal added straight into a column starts at that stage', async () => {
        const created = deal({
            id: 9,
            name: 'New proposal deal',
            stage: 'proposal',
            probability: 50,
        });
        let pipelineCalls = 0;
        const fetchMock = vi.fn(
            async (input: RequestInfo | URL, init?: RequestInit) => {
                const url =
                    String(input)
                        .replace(/^https?:\/\/[^/]+/, '')
                        .replace(/^\/api/, '')
                        .split('?')[0] || '/';
                const method = (init?.method ?? 'GET').toUpperCase();
                const key = `${method} ${url}`;
                if (key === 'GET /pipeline') {
                    pipelineCalls += 1;
                    // First call: empty board. Second call (after reload): deal present.
                    return {
                        ok: true,
                        status: 200,
                        json: async () =>
                            columns(
                                pipelineCalls === 1
                                    ? {}
                                    : { proposal: [created] },
                            ),
                    } as unknown as Response;
                }
                if (key === 'GET /organizations') {
                    return {
                        ok: true,
                        status: 200,
                        json: async () => [org],
                    } as unknown as Response;
                }
                if (key === 'POST /deals') {
                    return {
                        ok: true,
                        status: 201,
                        json: async () => created,
                    } as unknown as Response;
                }
                return {
                    ok: false,
                    status: 404,
                    json: async () => ({}),
                } as unknown as Response;
            },
        );
        vi.stubGlobal('fetch', fetchMock);
        render(<PipelineBoard />);
        await waitFor(() => screen.getByTestId('pipeline-column-new'));

        fireEvent.click(
            screen.getByRole('button', { name: /Add a new deal to proposal/i }),
        );

        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'New proposal deal' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Save deal/i }));

        await waitFor(() =>
            expect(screen.getByTestId('deal-card-9')).toBeDefined(),
        );

        const postCall = fetchMock.mock.calls.find(
            (c) =>
                String(c[0]).endsWith('/deals') &&
                String((c[1] as { method?: string })?.method).toUpperCase() ===
                    'POST',
        );
        const body = JSON.parse(
            String((postCall?.[1] as { body?: unknown })?.body),
        );
        expect(body.stage).toBe('proposal');
    });

    test('“next stage” right-arrow button moves a deal forward', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new', probability: 10 });
        const prompt = vi.spyOn(window, 'prompt').mockReturnValue('30');
        const fetchMock = await renderBoard(columns({ new: [a] }), {
            'PATCH /deals/1': {
                ...a,
                stage: 'qualified',
                probability: 30,
                position: 1,
            },
        });

        const nextButton = card(1).querySelector(
            '.pipeline-next-stage',
        )! as HTMLElement;
        fireEvent.click(nextButton);

        expect(prompt).toHaveBeenCalled();
        await waitFor(() =>
            expect(
                screen.getByTestId('deal-card-1').getAttribute('data-stage'),
            ).toBe('qualified'),
        );
        await waitFor(() =>
            expect(cardInColumn(1, 'qualified')).not.toBeNull(),
        );

        const body = patchBodyFor(fetchMock, 1);
        expect(body.stage).toBe('qualified');
        expect(body.probability).toBe(30);
    });

    test('late deals stand out on their pipeline card', async () => {
        const late = deal({
            id: 1,
            name: 'Late deal',
            stage: 'new',
            expected_close_date: '2020-01-01',
        });
        const onTime = deal({
            id: 2,
            name: 'On time',
            stage: 'new',
            expected_close_date: '2030-01-01',
        });
        const wonLate = deal({
            id: 3,
            name: 'Won but old date',
            stage: 'won',
            expected_close_date: '2020-01-01',
        });
        await renderBoard(columns({ new: [late, onTime], won: [wonLate] }));

        expect(card(1).classList.contains('pipeline-card-late')).toBe(true);
        expect(
            screen
                .getByTestId('deal-card-1')
                .querySelector('.pipeline-card-late-flag')?.textContent,
        ).toBe('Late');

        expect(card(2).classList.contains('pipeline-card-late')).toBe(false);
        // Won deals are not open, so an old expected close date does not flag them late.
        expect(card(3).classList.contains('pipeline-card-late')).toBe(false);
    });

    test('cancelling the probability prompt aborts the move', async () => {
        const a = deal({ id: 1, name: 'A', stage: 'new' });
        const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
        const fetchMock = await renderBoard(columns({ new: [a] }), {
            'PATCH /deals/1': { ...a, stage: 'qualified' },
        });

        fireEvent.dragStart(card(1));
        fireEvent.dragOver(
            screen.getByTestId('pipeline-column-deals-qualified'),
        );
        fireEvent.drop(screen.getByTestId('pipeline-column-deals-qualified'));

        await waitFor(() => expect(prompt).toHaveBeenCalled());
        expect(
            fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/deals/1')),
        ).toBe(false);
        expect(screen.getByTestId('deal-card-1')).toBeDefined();
        expect(cardInColumn(1, 'new')).not.toBeNull();
    });
});
