import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// No auto browser launch: the salesperson opens the browser themselves.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5174',
        changeOrigin: true
      },
    },
  },
});