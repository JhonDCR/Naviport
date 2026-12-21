import { defineConfig, devices } from '@playwright/test';

/**
 * E2E de navegador: la app (`ng serve --configuration e2e`, puerto 4300) contra una API de prueba
 * (`npm run e2e:servidor` en backend_navi, puerto 3100, base `naviport_e2e`). No toca la API ni la base
 * de desarrollo (3000 / `naviport`).
 *
 * Requiere MongoDB y Redis levantados (`docker compose up -d mongodb redis`).
 * Local: usa el Chrome instalado (`PW_CHANNEL=msedge` para Edge). En CI: el Chromium de Playwright.
 */
const enCI = !!process.env['CI'];
const canal = process.env['PW_CHANNEL'] ?? (enCI ? undefined : 'chrome');

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts$/,
  // Una sola API con estado compartido (sesiones, límite de intentos de login): en serie.
  fullyParallel: false,
  workers: 1,
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: enCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4300',
    channel: canal,
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'web', testMatch: /web\/.*\.e2e\.ts$/, use: { ...devices['Desktop Chrome'], channel: canal, viewport: { width: 1366, height: 860 } } },
    { name: 'movil', testMatch: /movil\/.*\.e2e\.ts$/, use: { ...devices['Pixel 7'], channel: canal } },
  ],
  webServer: [
    {
      command: 'npm --prefix ../backend_navi run e2e:servidor',
      url: 'http://127.0.0.1:3100/api/v1/health',
      timeout: 180_000,
      reuseExistingServer: !enCI,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: 'npx ng serve --configuration e2e',
      url: 'http://localhost:4300',
      timeout: 240_000,
      reuseExistingServer: !enCI,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
