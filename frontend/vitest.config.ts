import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        include: ['tests/**/*.test.{ts,tsx}'],
        fileParallelism: false,
        setupFiles: ['./tests/setupTests.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'clover'],
            include: ['src/**/*.{ts,tsx}'],
            thresholds: {
                all: 80,
            },
        },
    },
});
