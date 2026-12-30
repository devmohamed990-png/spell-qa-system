import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { jsonFileStore } from './server/json-file-store.ts';

const env = process.env;
const dataDir = env.QA_DATA_DIR || fileURLToPath(new URL('./data', import.meta.url));
const list = (v?: string) => v?.split(',').map((x) => x.trim()).filter(Boolean);
const store = jsonFileStore({
  dataDir,
  // First start on an empty data folder (a Railway volume): the seed always comes from the repository.
  seedDir: fileURLToPath(new URL('./data/seed', import.meta.url)),
  // Hosted demo (DEPLOYMENT.md): all optional, none set for local development. The license PUBLIC key is compiled in and never configurable.
  demo: env.QA_DEMO === '1',
  demoPassword: env.QA_DEMO_PASSWORD,
  seedCompanies: list(env.QA_SEED_COMPANIES),
  adminPassword: env.QA_ADMIN_PASSWORD,
  installationId: env.QA_INSTALLATION_ID,
  licenseKey: env.QA_LICENSE_KEY,
});

export default defineConfig({
  plugins: [react(), tailwindcss(), store],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/data/**'] } },
  preview: { port: Number(env.PORT) || 5180, strictPort: true, allowedHosts: ['.up.railway.app', ...(list(env.QA_ALLOWED_HOSTS) ?? [])] },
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

