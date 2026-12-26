// The global search results dropdown: error, searching and no-results
// messages, or the matches grouped by record type. Selecting a result
// navigates straight to that record.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { SearchResults } from '../../lib/api';
import { SearchMessage } from './SearchMessage';
import { SearchResultGroup } from './SearchResultGroup';

interface GlobalSearchResultsProps {
    query: string;
    results: SearchResults | null;
    error: string | null;
    onSelect: () => void;
}

export function GlobalSearchResults({
    query,
    results,
    error,
    onSelect,
}: GlobalSearchResultsProps) {
    return (
        <div className="global-search-results" id="global-search-results">
            {resultsContent(query, results, error, onSelect)}
        </div>
    );
}

function resultsContent(
    query: string,
    results: SearchResults | null,
    error: string | null,
    onSelect: () => void,
): ReactNode {
    if (error !== null) return <SearchMessage>{error}</SearchMessage>;
    if (results === null) return <SearchMessage live>Searching…</SearchMessage>;
    if (!hasSearchResults(results)) {
        return <SearchMessage>No results for “{query}”</SearchMessage>;
    }
    return resultSections(results).map((section) => (
        <SearchResultGroup key={section.title} title={section.title}>
            {section.links.map((link) => (
                <li key={link.id}>
                    <Link to={link.path} onClick={onSelect}>
                        {link.label}
                    </Link>
                </li>
            ))}
        </SearchResultGroup>
    ));
}

interface ResultLink {
    id: number;
    path: string;
    label: ReactNode;
}

interface ResultSection {
    title: string;
    links: ResultLink[];
}

function resultSections(results: SearchResults): ResultSection[] {
    return [
        {
            title: 'Organizations',
            links: results.organizations.map((organization) => ({
                id: organization.id,
                path: `/organizations/${organization.id}`,
                label: organization.name,
            })),
        },
        {
            title: 'Contacts',
            links: results.contacts.map((contact) => ({
                id: contact.id,
                path: `/contacts/${contact.id}`,
                label: (
                    <>
                        {contact.name}
                        {contact.email !== null && (
                            <span className="global-search-detail">
                                {' '}
                                {contact.email}
                            </span>
                        )}
                    </>
                ),
            })),
        },
        {
            title: 'Deals',
            links: results.deals.map((deal) => ({
                id: deal.id,
                path: `/deals/${deal.id}`,
                label: deal.name,
            })),
        },
    ].filter((section) => section.links.length > 0);
}

function hasSearchResults(results: SearchResults): boolean {
    return (
        results.organizations.length > 0 ||
        results.contacts.length > 0 ||
        results.deals.length > 0
    );
}
