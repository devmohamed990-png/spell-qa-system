import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { jsonFileStore } from './server/json-file-store.ts';

const dataDir = fileURLToPath(new URL('./data', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss(), jsonFileStore({ dataDir })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/data/**'] } },
  preview: { port: 5180, strictPort: true },
  build: {
    chunkSizeWarningLimit: 900,
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
