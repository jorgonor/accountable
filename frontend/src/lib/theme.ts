// Theme: light, dark, or system (follows device preference), remembered in localStorage.
const KEY = 'accountable-theme';

export type Theme = 'light' | 'dark' | 'system';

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
    return saved === 'light' || saved === 'dark' || saved === 'system'
        ? saved
        : 'light';
}

// Resolves a stored theme to the actual light/dark theme applied to the page.
// 'system' follows the device's prefers-color-scheme setting.
export function getResolvedTheme(theme: Theme): 'light' | 'dark' {
    if (theme !== 'system') return theme;
    return typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
}

export function applyTheme(theme: Theme): void {
    const resolved = getResolvedTheme(theme);
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
        meta.setAttribute(
            'content',
            resolved === 'dark' ? '#04232E' : '#F0F4F5',
        );
    }
    try {
        localStorage.setItem(KEY, theme);
    } catch {
        // localStorage not available (e.g. in tests); ignore.
    }
}

export function toggleTheme(current: Theme): Theme {
    const next: Theme =
        current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light';
    applyTheme(next);
    return next;
}
