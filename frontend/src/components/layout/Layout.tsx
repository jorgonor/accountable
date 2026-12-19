// App shell: skip link, brand header, main navigation, main content.
// Includes the theme toggle (light / dark, remembered in localStorage).

import React, { type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { getTheme, toggleTheme, type Theme } from '../../lib/theme';

const NAV_ITEMS: { to: string; label: string; end?: boolean }[] = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/organizations', label: 'Organizations' },
    { to: '/contacts', label: 'Contacts' },
    { to: '/deals', label: 'Deals' },
    { to: '/pipeline', label: 'Pipeline' },
    { to: '/recycle-bin', label: 'Recycle bin' },
];

export function Layout({ children }: { children: ReactNode }) {
    const [theme, setTheme] = React.useState<Theme>(getTheme);

    function handleThemeToggle(): void {
        setTheme(toggleTheme(theme));
    }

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
                <button
                    className="icon-button"
                    aria-label={
                        theme === 'light'
                            ? 'Switch to dark mode'
                            : 'Switch to light mode'
                    }
                    onClick={handleThemeToggle}
                >
                    {theme === 'light' ? (
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                        </svg>
                    ) : (
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="5"></circle>
                            <line x1="12" y1="1" x2="12" y2="3"></line>
                            <line x1="12" y1="21" x2="12" y2="23"></line>
                            <line
                                x1="4.22"
                                y1="4.22"
                                x2="5.64"
                                y2="5.64"
                            ></line>
                            <line
                                x1="18.36"
                                y1="18.36"
                                x2="19.78"
                                y2="19.78"
                            ></line>
                            <line x1="1" y1="12" x2="3" y2="12"></line>
                            <line x1="21" y1="12" x2="23" y2="12"></line>
                            <line
                                x1="4.22"
                                y1="19.78"
                                x2="5.64"
                                y2="18.36"
                            ></line>
                            <line
                                x1="18.36"
                                y1="5.64"
                                x2="19.78"
                                y2="4.22"
                            ></line>
                        </svg>
                    )}
                </button>
            </header>
            <main id="main" tabIndex={-1}>
                {children}
            </main>
        </>
    );
}
