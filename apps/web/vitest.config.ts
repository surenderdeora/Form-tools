import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // next-intl's ESM build imports 'next/server' without an extension, which only a bundler
    // resolves; inlining lets Vite resolve it (proxy tests run the real next-intl middleware).
    server: { deps: { inline: ['next-intl'] } },
    coverage: {
      provider: 'v8',
      // Pure modules are unit-tested here; pages and components are covered by the browser
      // suites (e2e/), which render them in Chromium, WebKit and Firefox.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
    },
  },
});
