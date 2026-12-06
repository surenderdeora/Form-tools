import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts'],
    environment: 'node',
    // PGlite boots a WASM PostgreSQL per file; give cold starts room on slow machines.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // main.ts only wires real connections together; it is exercised by the integration suite.
      exclude: ['src/**/*.test.ts', 'src/main.ts'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
    },
  },
});
