// DataTable tests: search filtering, sortable headings, empty states,
// per-row actions.

import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { DataTable } from '../src/components/DataTable';
import { useTableState, type ColumnDef } from '../src/lib/hooks';

interface Row {
    id: number;
    name: string;
    amount: number;
}

const rows: Row[] = [
    { id: 1, name: 'Acme ERP rollout', amount: 7500000 },
    { id: 2, name: 'Globex maintenance', amount: 4500000 },
    { id: 3, name: 'Acme training', amount: 1200000 },
];

const columns: ColumnDef<Row>[] = [
    {
        key: 'name',
        header: 'Name',
        sortValue: (row) => row.name.toLowerCase(),
        render: (row) => row.name,
    },
    {
        key: 'amount',
        header: 'Amount',
        sortValue: (row) => row.amount,
        numeric: true,
        render: (row) => String(row.amount),
    },
];

function Harness() {
    const table = useTableState(rows, columns, {
        searchText: (row) => `${row.name} ${row.amount}`,
        defaultSort: 'name',
    });
    return (
        <DataTable
            rows={table.visibleRows}
            columns={columns}
            rowKey={(row) => row.id}
            query={table.query}
            onQueryChange={table.setQuery}
            sortKey={table.sortKey}
            sortDir={table.sortDir}
            onSortToggle={table.toggleSort}
            searchPlaceholder="Search rows"
            emptyMessage="Nothing here yet."
            renderRowActions={(row) => (
                <span>
                    <button type="button" onClick={() => undefined}>
                        Edit {row.name}
                    </button>
                    <button type="button" onClick={() => undefined}>
                        Delete {row.name}
                    </button>
                </span>
            )}
        />
    );
}

function renderTable() {
    return render(
        <MemoryRouter>
            <Harness />
        </MemoryRouter>,
    );
}

afterEach(cleanup);

describe('DataTable', () => {
    test('renders all rows with an actions column', () => {
        renderTable();
        const table = screen.getByRole('table');
        expect(within(table).getByText('Acme ERP rollout')).toBeDefined();
        expect(within(table).getByText('Globex maintenance')).toBeDefined();
        expect(within(table).getByText('Acme training')).toBeDefined();
        expect(screen.getAllByRole('button', { name: /Edit/ })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: /Delete/ })).toHaveLength(
            3,
        );
    });

    test('search box filters rows', () => {
        renderTable();
        const search = screen.getByRole('searchbox', { name: 'Search rows' });
        fireEvent.change(search, { target: { value: 'acme' } });
        const table = screen.getByRole('table');
        expect(within(table).getByText('Acme ERP rollout')).toBeDefined();
        expect(within(table).getByText('Acme training')).toBeDefined();
        expect(within(table).queryByText('Globex maintenance')).toBeNull();
    });

    test('shows an empty state when search matches nothing', () => {
        renderTable();
        const search = screen.getByRole('searchbox', { name: 'Search rows' });
        fireEvent.change(search, { target: { value: 'zzz' } });
        expect(screen.getByText(/No matches for/)).toBeDefined();
        expect(screen.queryByRole('table')).toBeNull();
    });

    test('shows the empty message when there are no rows', () => {
        render(
            <MemoryRouter>
                <DataTable
                    rows={[]}
                    columns={columns}
                    rowKey={(row) => row.id}
                    query=""
                    onQueryChange={() => undefined}
                    sortKey={null}
                    sortDir="asc"
                    onSortToggle={() => undefined}
                    emptyMessage="Nothing here yet."
                />
            </MemoryRouter>,
        );
        expect(screen.getByText('Nothing here yet.')).toBeDefined();
    });

    test('sortable headings sort and toggle direction, with aria-sort', () => {
        renderTable();
        const nameHeader = screen.getByRole('button', { name: /^Name/ });
        const amountHeader = screen.getByRole('button', { name: /^Amount/ });

        const cellTexts = (columnIndex: number) =>
            within(screen.getByRole('table'))
                .getAllByRole('row')
                .slice(1)
                .map(
                    (row) =>
                        within(row).getAllByRole('cell')[columnIndex]
                            .textContent,
                );

        // Default sort is name ascending.
        expect(cellTexts(0)).toEqual([
            'Acme ERP rollout',
            'Acme training',
            'Globex maintenance',
        ]);
        expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe(
            'ascending',
        );

        // Clicking the visibly active heading reverses it.
        fireEvent.click(nameHeader);
        expect(cellTexts(0)).toEqual([
            'Globex maintenance',
            'Acme training',
            'Acme ERP rollout',
        ]);
        expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe(
            'descending',
        );

        // Sorting by the numeric amount column orders by value ascending.
        fireEvent.click(amountHeader);
        expect(cellTexts(1)).toEqual(['1200000', '4500000', '7500000']);
        expect(amountHeader.closest('th')?.getAttribute('aria-sort')).toBe(
            'ascending',
        );

        // Clicking it again reverses.
        fireEvent.click(amountHeader);
        expect(cellTexts(1)).toEqual(['7500000', '4500000', '1200000']);
    });
});
