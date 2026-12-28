import { defineConfig, devices } from '@playwright/test';

const endereco = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // Sem service worker, um teste não recebe a página que outro deixou em cache; e2e/pwa.spec.ts o libera.
  use: { baseURL: endereco, locale: 'pt-BR', trace: 'retain-on-failure', serviceWorkers: 'block' },
  projects: [{ name: 'chromium', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: endereco,
    reuseExistingServer: false,
  },
});
