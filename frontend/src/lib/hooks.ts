// Shared hooks: data fetching and URL-synced table state (search, sort).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from './api';

export interface ResourceState<T> {
    data: T | null;
    loading: boolean;
    error: string | null;
    reload: () => void;
}

// Fetches once on mount and whenever deps change; exposes reload().
export function useResource<T>(
    fetcher: () => Promise<T>,
    deps: readonly unknown[],
): ResourceState<T> {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [nonce, setNonce] = useState(0);
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        fetcherRef
            .current()
            .then((result) => {
                if (cancelled) return;
                setData(result);
                setError(null);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                setError(errorMessage(err));
                setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // deps is provided by the caller and must be a stable-length array.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, nonce]);

    const reload = useCallback(() => setNonce((n) => n + 1), []);
    return { data, loading, error, reload };
}

// Calls onDismiss when a pointer-down happens outside the referenced
// element, while active (e.g. closing a dropdown or menu).
export function useDismissOnOutsidePointerDown<T extends HTMLElement>(
    ref: RefObject<T | null>,
    active: boolean,
    onDismiss: () => void,
): void {
    useEffect(() => {
        if (!active) return;
        function onPointerDown(event: MouseEvent): void {
            if (
                ref.current !== null &&
                !ref.current.contains(event.target as Node)
            ) {
                onDismiss();
            }
        }
        document.addEventListener('mousedown', onPointerDown);
        return () => document.removeEventListener('mousedown', onPointerDown);
    }, [active, onDismiss, ref]);
}

export interface ColumnDef<T> {
    key: string;
    header: string;
    // Value used when sorting by this column. Omit to make the column unsortable.
    sortValue?: (row: T) => string | number;
    numeric?: boolean;
    render: (row: T) => ReactNode;
}

export type SortDir = 'asc' | 'desc';

interface TableStateOptions<T> {
    // Text a row is searched against (lowercased internally).
    searchText: (row: T) => string;
    // Column key to sort by when the URL has no sort parameter.
    defaultSort?: string;
}

export interface TableState<T> {
    query: string;
    setQuery: (query: string) => void;
    sortKey: string | null;
    sortDir: SortDir;
    toggleSort: (key: string) => void;
    visibleRows: T[];
}

// Search and sort state kept in the URL query params (?q=, ?sort=, ?dir=)
// so filters and sorting are shareable and survive refresh.
export function useTableState<T>(
    rows: T[],
    columns: ColumnDef<T>[],
    options: TableStateOptions<T>,
): TableState<T> {
    const [searchParams, setSearchParams] = useSearchParams();

    const query = searchParams.get('q') ?? '';
    const sortKey = searchParams.get('sort') ?? options.defaultSort ?? null;
    const sortDir: SortDir =
        searchParams.get('dir') === 'desc' ? 'desc' : 'asc';

    const setQuery = useCallback(
        (next: string) => {
            const params = new URLSearchParams(searchParams);
            if (next === '') params.delete('q');
            else params.set('q', next);
            setSearchParams(params, { replace: true });
        },
        [searchParams, setSearchParams],
    );

    const toggleSort = useCallback(
        (key: string) => {
            const params = new URLSearchParams(searchParams);
            // The effective sort key includes the default: clicking a heading that is
            // visibly active (even via defaultSort) reverses it.
            const activeKey = params.get('sort') ?? options.defaultSort ?? null;
            if (activeKey === key) {
                const currentDir =
                    params.get('dir') === 'desc' ? 'desc' : 'asc';
                params.set('sort', key);
                params.set('dir', currentDir === 'asc' ? 'desc' : 'asc');
            } else {
                params.set('sort', key);
                params.set('dir', 'asc');
            }
            setSearchParams(params, { replace: true });
        },
        [searchParams, setSearchParams, options.defaultSort],
    );

    const visibleRows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        let result = rows;
        if (needle !== '') {
            result = result.filter((row) =>
                options.searchText(row).toLowerCase().includes(needle),
            );
        }
        if (sortKey === null) return result;
        const column = columns.find((c) => c.key === sortKey);
        if (!column?.sortValue) return result;
        const sortValue = column.sortValue;
        const sorted = [...result].sort((a, b) => {
            const va = sortValue(a);
            const vb = sortValue(b);
            let comparison: number;
            if (typeof va === 'number' && typeof vb === 'number')
                comparison = va - vb;
            else comparison = String(va).localeCompare(String(vb));
            return sortDir === 'asc' ? comparison : -comparison;
        });
        return sorted;
    }, [rows, query, sortKey, sortDir, columns, options]);

    return { query, setQuery, sortKey, sortDir, toggleSort, visibleRows };
}
