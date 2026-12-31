// Main navigation links in the top bar.

import { NavLink } from 'react-router-dom';

const NAV_ITEMS: { to: string; label: string; end?: boolean }[] = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/organizations', label: 'Organizations' },
    { to: '/contacts', label: 'Contacts' },
    { to: '/deals', label: 'Deals' },
    { to: '/pipeline', label: 'Pipeline' },
    { to: '/exchange-rates', label: 'Exchange Rates' },
    { to: '/recycle-bin', label: 'Recycle bin' },
];

export function MainNavigation() {
    return (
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
    );
}
