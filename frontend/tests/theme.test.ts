// Theme manager tests: Light / Dark / System choices, localStorage
// persistence across reloads, and System following device preference
// changes without overriding a manual Light/Dark choice.

import { afterAll, afterEach, describe, expect, test } from 'vitest';
import {
    applyTheme,
    getResolvedTheme,
    getTheme,
    setTheme,
} from '../src/lib/theme';
import { cleanupMocks } from './helpers';

// One shared, controllable prefers-color-scheme mock: theme.ts registers its
// listener once against whatever matchMedia returns, so every test drives
// this same media-query object.
const media = {
    matches: false,
    listeners: new Set<(event: { matches: boolean }) => void>(),
    addEventListener(
        _type: string,
        listener: (event: { matches: boolean }) => void,
    ): void {
        media.listeners.add(listener);
    },
    removeEventListener(
        _type: string,
        listener: (event: { matches: boolean }) => void,
    ): void {
        media.listeners.delete(listener);
    },
    emitChange(): void {
        for (const listener of Array.from(media.listeners)) {
            listener({ matches: media.matches });
        }
    },
};

// theme.ts reads window.matchMedia, so stub it there (stubbing the global
// does not reach jsdom's window).
window.matchMedia = (() => media) as typeof window.matchMedia;

afterEach(() => {
    cleanupMocks();
    media.matches = false;
    delete document.documentElement.dataset.theme;
});

afterAll(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('theme persistence', () => {
    test('defaults to light and returns a saved valid theme', () => {
        expect(getTheme()).toBe('light');
        localStorage.setItem('accountable-theme', 'dark');
        expect(getTheme()).toBe('dark');
        localStorage.setItem('accountable-theme', 'system');
        expect(getTheme()).toBe('system');
    });

    test('an unrecognised saved value falls back to light', () => {
        localStorage.setItem('accountable-theme', 'neon');
        expect(getTheme()).toBe('light');
    });

    test('choosing a theme persists it and applies it to the page', () => {
        setTheme('dark');
        expect(localStorage.getItem('accountable-theme')).toBe('dark');
        expect(document.documentElement.dataset.theme).toBe('dark');
        // A reload reads the same choice back.
        expect(getTheme()).toBe('dark');

        setTheme('light');
        expect(localStorage.getItem('accountable-theme')).toBe('light');
        expect(document.documentElement.dataset.theme).toBe('light');
    });
});

describe('system theme', () => {
    test('resolves to the device preference', () => {
        media.matches = true;
        expect(getResolvedTheme('system')).toBe('dark');
        media.matches = false;
        expect(getResolvedTheme('system')).toBe('light');
        // Manual choices never follow the device.
        expect(getResolvedTheme('dark')).toBe('dark');
        expect(getResolvedTheme('light')).toBe('light');
    });

    test('follows a device preference change while System is selected', () => {
        setTheme('system');
        expect(document.documentElement.dataset.theme).toBe('light');

        media.matches = true;
        media.emitChange();
        expect(document.documentElement.dataset.theme).toBe('dark');

        media.matches = false;
        media.emitChange();
        expect(document.documentElement.dataset.theme).toBe('light');
    });

    test('a device preference change does not override a manual choice', () => {
        applyTheme('system');
        setTheme('dark');
        media.matches = false;
        media.emitChange();
        expect(document.documentElement.dataset.theme).toBe('dark');
        expect(getTheme()).toBe('dark');
    });
});
