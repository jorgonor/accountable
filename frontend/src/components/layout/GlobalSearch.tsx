// Top bar global search: an input that finds any organization, contact or
// deal instantly, with the grouped results in a dropdown below it.

import {
    useCallback,
    useRef,
    useState,
    type ChangeEvent,
    type KeyboardEvent,
} from 'react';
import { useDismissOnOutsidePointerDown } from '../../lib/hooks';
import { GlobalSearchResults } from './GlobalSearchResults';
import { useGlobalSearch } from './useGlobalSearch';

export function GlobalSearch() {
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const trimmed = query.trim();
    const { results, error } = useGlobalSearch(trimmed);

    const close = useCallback(() => setOpen(false), []);
    useDismissOnOutsidePointerDown(containerRef, open, close);

    function handleSelectResult(): void {
        setOpen(false);
        setQuery('');
    }

    function handleQueryChange(event: ChangeEvent<HTMLInputElement>): void {
        setQuery(event.target.value);
        setOpen(true);
    }

    function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (event.key === 'Escape') setOpen(false);
    }

    return (
        <form
            role="search"
            onSubmit={(event) => event.preventDefault()}
            className="global-search-form"
        >
            <div className="global-search" ref={containerRef}>
                <label
                    className="visually-hidden"
                    htmlFor="global-search-input"
                >
                    Global search
                </label>
                <input
                    id="global-search-input"
                    className="search-input global-search-input"
                    type="search"
                    role="combobox"
                    aria-expanded={open && trimmed !== ''}
                    aria-controls="global-search-results"
                    aria-autocomplete="list"
                    autoComplete="off"
                    placeholder="Find organizations, contacts, deals"
                    value={query}
                    onChange={handleQueryChange}
                    onFocus={() => setOpen(true)}
                    onKeyDown={handleInputKeyDown}
                />
                {open && trimmed !== '' && (
                    <GlobalSearchResults
                        query={trimmed}
                        results={results}
                        error={error}
                        onSelect={handleSelectResult}
                    />
                )}
            </div>
        </form>
    );
}
