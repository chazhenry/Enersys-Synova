import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
const env = (globalThis as {process?: {env: Record<string, string | undefined>}}).process?.env ?? {};
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {port: 5174, proxy: {'/api': {target: env.SYNOVA_API_TARGET ?? 'http://127.0.0.1:8000', ws: true}}},
  build: {chunkSizeWarningLimit: 1800},
});
