import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/**
 * Pure modules are tested in Node; canvas, pdf.js and worker code is tested in real browsers
 * through Playwright (ADR-0051). V8 coverage reads Chromium's DevTools protocol, so `pnpm test`
 * measures coverage over the Node and Chromium runs and then repeats the browser tests in Firefox
 * and WebKit.
 */
export default defineConfig({
  optimizeDeps: {
    // Pre-bundled up front: discovering them mid-run makes Vite reload the test page.
    include: [
      'comlink',
      'fflate',
      'pdf-lib',
      'pdfjs-dist/legacy/build/pdf.mjs',
      'pdfjs-dist/legacy/build/pdf.worker.mjs',
      'upng-js',
    ],
  },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/test-support/**'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          include: ['src/**/*.browser.test.ts'],
          testTimeout: 30_000,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            screenshotFailures: false,
            instances: [
              { browser: 'chromium', name: 'chromium' },
              { browser: 'firefox', name: 'firefox' },
              { browser: 'webkit', name: 'webkit' },
            ],
          },
        },
      },
    ],
  },
});
