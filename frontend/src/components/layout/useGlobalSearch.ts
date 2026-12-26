// Global search fetching: instant results as the query changes (the backend
// matches case-insensitively). A stale response never overwrites a newer
// query, and an empty query fetches nothing.

import { useEffect, useState } from 'react';
import { api, errorMessage, type SearchResults } from '../../lib/api';

export interface GlobalSearchState {
    results: SearchResults | null;
    error: string | null;
}

export function useGlobalSearch(trimmedQuery: string): GlobalSearchState {
    const [results, setResults] = useState<SearchResults | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (trimmedQuery === '') {
            setResults(null);
            setError(null);
            return;
        }
        let cancelled = false;
        api.search
            .query(trimmedQuery)
            .then((data) => {
                if (!cancelled) {
                    setResults(data);
                    setError(null);
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setResults(null);
                    setError(errorMessage(err));
                }
            });
        return () => {
            cancelled = true;
        };
    }, [trimmedQuery]);

    return { results, error };
}
