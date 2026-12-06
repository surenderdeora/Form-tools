import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts'],
    environment: 'node',
    // PGlite boots a WASM PostgreSQL per file; give cold starts room on slow machines.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The CLI runs in a child process (tested behaviourally in migrate.test.ts). The test
      // helpers are test infrastructure; the Docker-backed ones run in the integration suites.
      exclude: ['src/**/*.test.ts', 'src/test-helpers.ts', 'src/test-containers.ts', 'src/cli/**'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
    },
  },
});
