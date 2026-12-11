import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { API_ROUTES } from '@formtools/shared/routes';
import { BASELINE_SECURITY_HEADERS, serializeCsp } from '@formtools/shared/security';
import { ENGINE_ASSETS_CACHE_CONTROL, ENGINE_ASSETS_PATH } from './src/lib/engine-assets';
import { buildTimeEnv } from './src/lib/env';
import { notFoundRewrites } from './src/lib/not-found-rewrites';

/**
 * `next dev` reads .env files only from apps/web, but the repo keeps one .env at the root
 * (written by `pnpm setup:dev`, shared with the API). Load it here, in development only:
 * Node's `--env-file` flag cannot be used because Next.js forwards it to its server process
 * through NODE_OPTIONS, where Node rejects it. Values already set in the environment win.
 */
const ROOT_ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));
if (process.env.NODE_ENV === 'development' && existsSync(ROOT_ENV_FILE)) {
  process.loadEnvFile(ROOT_ENV_FILE);
}

const env = buildTimeEnv();
const httpsSite = env.SITE_URL.startsWith('https://');

/**
 * Enforced on public pages (AGENTS.md §14, ADR-0016). Nonce-based script policies would force
 * dynamic rendering, so scripts are not restricted here; the strict policy is report-only
 * until P10 and the admin gets its own nonce policy from proxy.ts (P8).
 */
const PUBLIC_CSP = serializeCsp({
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
  ...(httpsSite ? { 'upgrade-insecure-requests': [] } : {}),
});

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  poweredByHeader: false,
  reactStrictMode: true,
  // Workspace packages ship TypeScript source (ADR-0006).
  transpilePackages: [
    '@formtools/config',
    '@formtools/shared',
    '@formtools/tool-engine',
    '@formtools/ui',
  ],
  headers() {
    return Promise.resolve([
      {
        source: '/:path*',
        headers: [
          ...Object.entries(BASELINE_SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
          { key: 'Content-Security-Policy', value: PUBLIC_CSP },
        ],
      },
      {
        // Folder names carry the package versions (ADR-0064).
        source: `${ENGINE_ASSETS_PATH}/:path*`,
        headers: [{ key: 'Cache-Control', value: ENGINE_ASSETS_CACHE_CONTROL }],
      },
    ]);
  },
  rewrites() {
    return Promise.resolve({
      beforeFiles: [],
      // Caddy routes these to the API in production; the rewrites make `next dev`/`next start`
      // behave the same on a developer machine.
      afterFiles: [
        {
          source: `${API_ROUTES.events}/:path*`,
          destination: `${env.API_INTERNAL_URL}${API_ROUTES.events}/:path*`,
        },
        { source: API_ROUTES.events, destination: `${env.API_INTERNAL_URL}${API_ROUTES.events}` },
        { source: '/v1/:path*', destination: `${env.API_INTERNAL_URL}/v1/:path*` },
      ],
      // Unknown URLs get the prerendered, localized 404 page (ADR-0042).
      fallback: notFoundRewrites(),
    });
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
