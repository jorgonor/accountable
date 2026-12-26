// A single status line inside the global search dropdown (searching,
// no results, or an error).

import type { ReactNode } from 'react';

interface SearchMessageProps {
    children: ReactNode;
    live?: boolean;
}

export function SearchMessage({ children, live }: SearchMessageProps) {
    return (
        <p
            className="global-search-message"
            aria-live={live ? 'polite' : undefined}
        >
            {children}
        </p>
    );
}
