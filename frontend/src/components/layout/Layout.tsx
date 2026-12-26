// App shell: skip link, brand header, main navigation, main content.
// Includes a theme selector (light / dark / system) and a sign out button.

import React, { type ReactNode, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { applyTheme, getTheme, toggleTheme, type Theme } from '../../lib/theme';
import { signOut } from '../../lib/auth';

const NAV_ITEMS: { to: string; label: string; end?: boolean }[] = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/organizations', label: 'Organizations' },
    { to: '/contacts', label: 'Contacts' },
    { to: '/deals', label: 'Deals' },
    { to: '/pipeline', label: 'Pipeline' },
    { to: '/recycle-bin', label: 'Recycle bin' },
];

// Icon for the theme selector, based on the current theme.
function themeIcon(theme: Theme): React.ReactNode {
    const icon = (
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
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
    );

    if (theme === 'system') return icon;
    if (theme === 'light')
        return (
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
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
        );
    return (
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
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
    );
}

export function Layout({ children }: { children: ReactNode }) {
    const [theme, setTheme] = React.useState<Theme>(getTheme);

    // Apply the theme, re-applying when 'system' follows device preference changes.
    useEffect(() => {
        applyTheme(theme);
        if (theme === 'system') {
            const media = window.matchMedia('(prefers-color-scheme: dark)');
            const handler = () => applyTheme('system');
            media.addEventListener('change', handler);
            return () => media.removeEventListener('change', handler);
        }
    }, [theme]);

    function handleThemeToggle(): void {
        setTheme(toggleTheme(theme));
    }

    function handleSignOut(): void {
        signOut();
    }

    const ariaLabels: Record<Theme, string> = {
        light: 'Switch to dark mode',
        dark: 'Switch to light mode',
        system: 'Switch to light mode',
    };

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
                <div className="header-actions">
                    <button
                        className="icon-button theme-button"
                        aria-label={ariaLabels[theme]}
                        title={
                            theme.charAt(0).toUpperCase() +
                            theme.slice(1) +
                            ' theme'
                        }
                        onClick={handleThemeToggle}
                    >
                        {themeIcon(theme)}
                    </button>
                    <button
                        className="button button-danger signout-button"
                        onClick={handleSignOut}
                    >
                        Sign out
                    </button>
                </div>
            </header>
            <main id="main" tabIndex={-1}>
                {children}
            </main>
        </>
    );
}
