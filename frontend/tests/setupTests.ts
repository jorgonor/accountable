// Vitest setup: React act environment for testing-library, and a working
// localStorage for tests.
//
// Node 26 ships an experimental native `localStorage` global that is not
// available without --localstorage-file (it resolves to undefined and warns),
// and it shadows the one jsdom would provide. The app guards storage access
// (lib/theme.ts, lib/auth.ts), but tests need working storage for sessions
// and the theme, so replace it with a simple in-memory Storage.

export {};

declare global {
    var IS_REACT_ACT_ENVIRONMENT: boolean;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function defineMemoryStorage(): void {
    const store = new Map<string, string>();
    const storage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
            store.set(key, String(value));
        },
        removeItem: (key: string) => {
            store.delete(key);
        },
        clear: () => {
            store.clear();
        },
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        get length() {
            return store.size;
        },
    };
    Object.defineProperty(globalThis, 'localStorage', {
        value: storage,
        writable: true,
        configurable: true,
    });
}

defineMemoryStorage();
