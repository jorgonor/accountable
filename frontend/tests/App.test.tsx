import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import App from '../src/App';

describe('App', () => {
  test('renders without crashing (empty router)', () => {
    expect(() => render(<App />)).not.toThrow();
  });
});
