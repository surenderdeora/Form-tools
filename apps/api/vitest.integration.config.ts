import { defineConfig } from 'vitest/config';

/** Docker-backed suites (`pnpm test:integration`); CI runs them on every push. */
export default defineConfig({
  test: {
    include: ['test/**/*.integration.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 300_000,
    fileParallelism: false,
  },
});
