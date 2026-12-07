import { randomBytes } from 'node:crypto';
import { E2E_ADMIN_PATH, E2E_BASE_URL, E2E_PORT } from './constants';

/**
 * Environment of the production server under test, shared by the browser suites and Lighthouse
 * (ADR-0043). Nothing listens on API_INTERNAL_URL, so every run also proves that public pages work
 * while the API is down (AGENTS.md §15), and no publisher ID is set, so ads are off.
 */
export function testServerEnv(): Record<string, string> {
  return {
    NODE_ENV: 'production',
    LOG_LEVEL: 'warn',
    PORT: String(E2E_PORT),
    // IPv4 and IPv6 (`::` is dual-stack): Node resolves `localhost` to ::1 only, while browsers
    // may try 127.0.0.1 first, and a refused first attempt made Firefox fail under load.
    HOSTNAME: '::',
    SITE_URL: E2E_BASE_URL,
    API_INTERNAL_URL: 'http://127.0.0.1:4999',
    ADMIN_PATH: E2E_ADMIN_PATH,
    REVALIDATE_SECRET: randomBytes(32).toString('hex'),
  };
}

/** The server's liveness route, polled until the build answers. */
export const E2E_HEALTH_URL = `${E2E_BASE_URL}/api/internal/health`;
