// Shared data table: search box, sortable column headings, and per-row
// actions. Pure/presentational: rows arrive already filtered and sorted by
// useTableState (which keeps search and sort in the URL).

import type { ReactNode } from 'react';
import type { ColumnDef, SortDir } from '../lib/hooks';
import { EmptyState } from './EmptyState';

interface DataTableProps<T> {
    rows: T[];
    columns: ColumnDef<T>[];
    rowKey: (row: T) => number | string;
    query: string;
    onQueryChange: (query: string) => void;
    sortKey: string | null;
    sortDir: SortDir;
    onSortToggle: (key: string) => void;
    searchPlaceholder?: string;
    emptyMessage?: string;
    // Rendered in a trailing actions column when provided.
    renderRowActions?: (row: T) => ReactNode;
    actionsLabel?: string;
    loading?: boolean;
    // Optional per-row class, e.g. to highlight late deals.
    rowClassName?: (row: T) => string | undefined;
}

export function DataTable<T>({
    rows,
    columns,
    rowKey,
    query,
    onQueryChange,
    sortKey,
    sortDir,
    onSortToggle,
    searchPlaceholder = 'Search',
    emptyMessage = 'Nothing here yet.',
    renderRowActions,
    actionsLabel = 'Actions',
    loading = false,
    rowClassName,
}: DataTableProps<T>) {
    const hasActions = renderRowActions !== undefined;

    return (
        <div className="table-panel">
            <div className="table-toolbar">
                <input
                    type="search"
                    className="search-input"
                    value={query}
                    onChange={(event) => onQueryChange(event.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                />
            </div>

            {loading && rows.length === 0 ? (
                <div className="empty-state">
                    <p>Loading…</p>
                </div>
            ) : rows.length === 0 ? (
                <EmptyState
                    message={
                        query !== ''
                            ? `No matches for “${query}”.`
                            : emptyMessage
                    }
                />
            ) : (
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                {columns.map((column) => {
                                    const sortable =
                                        column.sortValue !== undefined;
                                    const active = sortKey === column.key;
                                    return (
                                        <th
                                            key={column.key}
                                            scope="col"
                                            aria-sort={
                                                active
                                                    ? sortDir === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : undefined
                                            }
                                            className={
                                                column.numeric
                                                    ? 'num'
                                                    : undefined
                                            }
                                        >
                                            {sortable ? (
                                                <button
                                                    type="button"
                                                    className="column-sort"
                                                    onClick={() =>
                                                        onSortToggle(column.key)
                                                    }
                                                    title={`Sort by ${column.header}`}
                                                >
                                                    {column.header}
                                                    <span
                                                        aria-hidden="true"
                                                        className="sort-arrow"
                                                    >
                                                        {active
                                                            ? sortDir === 'asc'
                                                                ? ' ↑'
                                                                : ' ↓'
                                                            : ' ↕'}
                                                    </span>
                                                </button>
                                            ) : (
                                                column.header
                                            )}
                                        </th>
                                    );
                                })}
                                {hasActions && (
                                    <th scope="col" className="actions-col">
                                        <span className="visually-hidden">
                                            {actionsLabel}
                                        </span>
                                    </th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr
                                    key={rowKey(row)}
                                    className={rowClassName?.(row)}
                                >
                                    {columns.map((column) => (
                                        <td
                                            key={column.key}
                                            className={
                                                column.numeric
                                                    ? 'num'
                                                    : undefined
                                            }
                                        >
                                            {column.render(row)}
                                        </td>
                                    ))}
                                    {hasActions && (
                                        <td className="actions-col">
                                            {renderRowActions?.(row)}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
