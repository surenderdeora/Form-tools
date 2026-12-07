import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL, E2E_PORT } from './e2e/support/constants';

const ci = process.env.CI !== undefined;

/**
 * Browser suites (AGENTS.md §2): Chromium, WebKit and Firefox on mobile and desktop, against the
 * production build served like the container. Nothing listens on API_INTERNAL_URL, so every run
 * also proves that public pages work while the API is down (AGENTS.md §15).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 2 : 0,
  ...(ci ? { workers: 2 } : {}),
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'] } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 14'] } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] } },
    // Firefox has no mobile emulation; a 360 px viewport covers the layout.
    {
      name: 'firefox-mobile',
      use: { ...devices['Desktop Firefox'], viewport: { width: 360, height: 740 } },
    },
  ],
  webServer: {
    command: 'node e2e/serve-build.ts',
    url: `${E2E_BASE_URL}/api/internal/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      NODE_ENV: 'production',
      LOG_LEVEL: 'warn',
      PORT: String(E2E_PORT),
      // IPv4 and IPv6 (`::` is dual-stack): Node resolves `localhost` to ::1 only, while browsers
      // may try 127.0.0.1 first, and a refused first attempt made Firefox fail under load.
      HOSTNAME: '::',
      SITE_URL: E2E_BASE_URL,
      API_INTERNAL_URL: 'http://127.0.0.1:4999',
      ADMIN_PATH: 'e2e-admin-area-0123456789',
      REVALIDATE_SECRET: randomBytes(32).toString('hex'),
    },
  },
});
