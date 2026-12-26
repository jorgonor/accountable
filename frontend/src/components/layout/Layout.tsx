// App shell: skip link, brand header with navigation, global search and
// the user menu, then the main content.

import type { ReactNode } from 'react';
import { Brand } from './Brand';
import { GlobalSearch } from './GlobalSearch';
import { MainNavigation } from './MainNavigation';
import { UserMenu } from './UserMenu';

export function Layout({ children }: { children: ReactNode }) {
    return (
        <>
            <a href="#main" className="skip-link">
                Skip to main content
            </a>
            <header className="app-header">
                <Brand />
                <MainNavigation />
                <div className="header-actions">
                    <GlobalSearch />
                    <UserMenu />
                </div>
            </header>
            <main id="main" tabIndex={-1}>
                {children}
            </main>
        </>
    );
}
