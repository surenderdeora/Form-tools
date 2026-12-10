import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL, E2E_DATA_COPY } from './e2e/support/constants';
import {
  dataServerEnv,
  E2E_DATA_HEALTH_URL,
  E2E_HEALTH_URL,
  E2E_STUB_API_HEALTH_URL,
  testServerEnv,
} from './e2e/support/server';

const ci = process.env.CI !== undefined;

/**
 * Browser suites (AGENTS.md §2): Chromium, WebKit and Firefox on mobile and desktop, against the
 * production build served like the container, with the API down (see e2e/support/server.ts).
 * Preset tests use a second server of the same build, with a stub API that publishes fixture
 * presets (ADR-0071).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 2 : 0,
  // Tool tests process real photos in every browser. Eight at once ran a 16 GB workstation out
  // of memory (ADR-0043 amendment), so local runs use at most four workers.
  workers: ci ? 2 : 4,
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
  webServer: [
    {
      command: 'node e2e/serve-build.ts',
      url: E2E_HEALTH_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: testServerEnv(),
    },
    {
      command: 'node --import tsx e2e/stub-api.ts',
      url: E2E_STUB_API_HEALTH_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: `node e2e/serve-build.ts ${E2E_DATA_COPY}`,
      url: E2E_DATA_HEALTH_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: dataServerEnv(),
    },
  ],
});
