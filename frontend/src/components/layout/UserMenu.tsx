// User menu under the signed-in user's initials: the email, the theme
// choice (Light, Dark, System) and Sign out.

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type KeyboardEvent,
} from 'react';
import { signOut, useSession } from '../../lib/auth';
import { useDismissOnOutsidePointerDown } from '../../lib/hooks';
import { applyTheme, getTheme, type Theme } from '../../lib/theme';

const THEME_OPTIONS: { value: Theme; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' },
];

export function UserMenu() {
    const session = useSession();
    const email = session?.email ?? '';
    const initials = getInitials(email);
    const [theme, setThemeState] = useState<Theme>(getTheme);
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    // Apply the chosen theme (persisted in localStorage by applyTheme).
    // While the choice is 'system', lib/theme.ts follows device preference
    // changes through its prefers-color-scheme listener.
    useEffect(() => {
        applyTheme(theme);
    }, [theme]);

    const closeMenu = useCallback(() => setOpen(false), []);
    useDismissOnOutsidePointerDown(containerRef, open, closeMenu);

    function handleThemeSelect(option: Theme): void {
        setThemeState(option);
    }

    function closeMenuAndRefocusTrigger(
        event: KeyboardEvent<HTMLElement>,
    ): void {
        if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.focus();
        }
    }

    return (
        <div className="user-menu" ref={containerRef}>
            <button
                ref={triggerRef}
                type="button"
                className="user-menu-button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`User menu${email !== '' ? ` for ${email}` : ''}`}
                title={email}
                onClick={() => setOpen((value) => !value)}
                onKeyDown={closeMenu}
            >
                <span aria-hidden="true">{initials}</span>
            </button>
            {open && (
                <div
                    className="user-menu-dropdown"
                    role="menu"
                    aria-label="User menu"
                    tabIndex={-1}
                    onKeyDown={closeMenuAndRefocusTrigger}
                >
                    {email !== '' && <p className="user-menu-email">{email}</p>}
                    <p className="user-menu-section" id="user-menu-theme-label">
                        Theme
                    </p>
                    <div role="group" aria-labelledby="user-menu-theme-label">
                        {THEME_OPTIONS.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                role="menuitemradio"
                                aria-checked={theme === option.value}
                                className="user-menu-item"
                                onClick={() => handleThemeSelect(option.value)}
                            >
                                <span>{option.label}</span>
                                {theme === option.value && (
                                    <span aria-hidden="true">✓</span>
                                )}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        role="menuitem"
                        className="user-menu-item user-menu-signout"
                        onClick={signOut}
                    >
                        Sign out
                    </button>
                </div>
            )}
        </div>
    );
}

// Initials shown on the user menu button, from the signed-in email:
// alice.smith@example.com -> AS, alice@example.com -> A.
export function getInitials(email: string): string {
    const localPart = email.split('@')[0] ?? '';
    const parts = localPart
        .split(/[^a-zA-Z0-9]+/)
        .filter((part) => part !== '');
    if (parts.length === 0) return '?';
    return parts
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('');
}
