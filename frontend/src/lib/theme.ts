// Theme: light (default) or dark, remembered in localStorage.
// No prefers-color-scheme following — the user's explicit choice wins.
const KEY = 'accountable-theme';

export type Theme = 'light' | 'dark';

function safeLocalStorage(): Storage | undefined {
    try {
        return localStorage;
    } catch {
        return undefined;
    }
}

export function getTheme(): Theme {
    const storage = safeLocalStorage();
    const saved = storage?.getItem(KEY);
    return saved === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
        meta.setAttribute('content', theme === 'dark' ? '#04232E' : '#F0F4F5');
    }
    try {
        localStorage.setItem(KEY, theme);
    } catch {
        // localStorage not available (e.g. in tests); ignore.
    }
}

export function toggleTheme(current: Theme): Theme {
    const next: Theme = current === 'light' ? 'dark' : 'light';
    applyTheme(next);
    return next;
}
