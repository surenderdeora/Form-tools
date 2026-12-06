/**
 * The production entry point (src/main.ts) as a real process, without Docker: PostgreSQL 19 is
 * PGlite served over the wire protocol and nothing listens on the Valkey port. Proves the API
 * boots from its environment, reports readiness honestly and degrades instead of failing.
 * Real PostgreSQL and Valkey, outages and graceful SIGTERM: api.integration.test.ts.
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASE_ROLES } from '@formtools/config/env';
import { runMigrations } from '@formtools/db/migrate';
import { seedDefaults } from '@formtools/db/seed';
import { API_ROUTES } from '@formtools/shared/routes';
import { API_CSP_DIRECTIVES, HSTS_HEADER_VALUE, parseCsp } from '@formtools/shared/security';
import {
  contactBody,
  freePort,
  postContact,
  readiness,
  startApi,
  waitForLog,
  type ApiInstance,
} from './api-process';

const VISITOR = { ip: '198.51.100.99', userAgent: 'process-test-browser' };

let pglite: PGlite | undefined;
let server: PGLiteSocketServer | undefined;
let api: ApiInstance | undefined;

function running(): ApiInstance {
  if (api === undefined) throw new Error('the API process did not start');
  return api;
}

beforeAll(async () => {
  pglite = new PGlite();
  await pglite.exec(`create role ${DATABASE_ROLES.app}`);
  server = new PGLiteSocketServer({ db: pglite, host: '127.0.0.1', port: 0, maxConnections: 10 });
  await server.start();
  // PGlite ignores credentials; the URL only has to be well-formed.
  const databaseUrl = `postgres://${DATABASE_ROLES.app}:unused@${server.getServerConn()}/postgres`;
  await runMigrations({
    url: databaseUrl,
    appRole: DATABASE_ROLES.app,
    afterMigrate: seedDefaults,
  });
  const closedPort = await freePort();
  api = await startApi('main', {
    databaseUrl,
    valkeyUrl: `redis://default:unused@127.0.0.1:${String(closedPort)}/0`,
  });
}, 120_000);

afterAll(async () => {
  api?.kill();
  await server?.stop();
  await pglite?.close();
});

describe('API process without Valkey', () => {
  it('boots, says that it runs without Valkey and is not ready', async () => {
    expect(await waitForLog(running(), 'api listening')).toBeDefined();
    expect(
      await waitForLog(
        running(),
        'starting without Valkey; cache and rate limits degrade until it is reachable',
      ),
    ).toBeDefined();
    expect(await readiness(running())).toEqual({
      status: 503,
      body: { status: 'unavailable', checks: { database: 'up', valkey: 'down' } },
    });
  });

  it('serves public settings straight from PostgreSQL', async () => {
    const response = await fetch(`${running().baseUrl}${API_ROUTES.publicSettings}`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(
      expect.arrayContaining(['branding', 'legal', 'ads', 'features', 'updatedAt']),
    );
  });

  it('accepts contact messages while rate limits fail open', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await postContact(
        running(),
        contactBody(`process-${String(attempt)}@example.com`),
        VISITOR,
      );
      expect(response.status).toBe(201);
    }
  });

  it('sends the security headers and keeps production internals private', async () => {
    const missing = await fetch(`${running().baseUrl}/v1/does-not-exist`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('strict-transport-security')).toBe(HSTS_HEADER_VALUE);
    expect(parseCsp(missing.headers.get('content-security-policy') ?? '')).toEqual(
      API_CSP_DIRECTIVES,
    );
    expect(missing.headers.get('x-content-type-options')).toBe('nosniff');
    expect(missing.headers.get('x-powered-by')).toBeNull();
    const openapi = await fetch(`${running().baseUrl}${API_ROUTES.openapi}`);
    expect(openapi.status).toBe(404);
  });

  it('never writes the client IP address to its output', () => {
    expect(running().output()).not.toContain(VISITOR.ip);
  });
});
