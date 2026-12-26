// One titled group of global search results (Organizations, Contacts, …).

import type { ReactNode } from 'react';

interface SearchResultGroupProps {
    title: string;
    children: ReactNode;
}

export function SearchResultGroup({ title, children }: SearchResultGroupProps) {
    return (
        <div className="global-search-group">
            <p className="global-search-group-title">{title}</p>
            <ul>{children}</ul>
        </div>
    );
}
