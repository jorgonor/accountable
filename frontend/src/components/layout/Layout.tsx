// App shell: skip link, brand header, main navigation, main content.

import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

const NAV_ITEMS: { to: string; label: string; end?: boolean }[] = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/organizations', label: 'Organizations' },
    { to: '/contacts', label: 'Contacts' },
    { to: '/deals', label: 'Deals' },
    { to: '/pipeline', label: 'Pipeline' },
    { to: '/recycle-bin', label: 'Recycle bin' },
];

export function Layout({ children }: { children: ReactNode }) {
    return (
        <>
            <a href="#main" className="skip-link">
                Skip to main content
            </a>
            <header className="app-header">
                <div className="brand" translate="no">
                    Accountable
                    <span className="brand-dot" aria-hidden="true">
                        .
                    </span>
                </div>
                <nav aria-label="Main">
                    <ul className="nav-list">
                        {NAV_ITEMS.map((item) => (
                            <li key={item.to}>
                                <NavLink to={item.to} end={item.end}>
                                    {item.label}
                                </NavLink>
                            </li>
                        ))}
                    </ul>
                </nav>
            </header>
            <main id="main" tabIndex={-1}>
                {children}
            </main>
        </>
    );
}
