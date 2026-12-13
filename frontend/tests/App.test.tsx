// App shell tests: navigation, skip link, unknown routes.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import App from '../src/App';

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

describe('App', () => {
  test('renders the dashboard placeholder on /', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeDefined();
    expect(screen.getByText(/dashboard is not built yet/i)).toBeDefined();
  });

  test('renders main navigation and a skip link', () => {
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toBeDefined();
    for (const label of ['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline', 'Recycle bin']) {
      expect(screen.getByRole('link', { name: label })).toBeDefined();
    }
    expect(screen.getByText('Skip to main content')).toBeDefined();
    expect(screen.getByRole('main')).toBeDefined();
  });

  test('unknown routes show a not-found page', () => {
    window.history.pushState({}, '', '/does-not-exist');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined();
  });
});