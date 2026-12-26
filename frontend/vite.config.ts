import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Ports can be overridden with environment variables so the e2e suite can run
// the app on its own ports, next to a running dev server, without clashing.
// The defaults are what `npm run dev` has always used.
const backendPort = process.env.ACCOUNTABLE_BACKEND_PORT ?? '5174';
const frontendPort = process.env.ACCOUNTABLE_FRONTEND_PORT ?? '5173';

// No auto browser launch: the salesperson opens the browser themselves.
export default defineConfig({
    envDir: '../',
    plugins: [react()],
    server: {
        port: Number(frontendPort),
        open: false,
        host: true,
        proxy: {
            '/api': {
                target: `http://localhost:${backendPort}`,
                changeOrigin: true,
            },
        },
    },
});
