/**
 * The real API process (src/main.ts, production mode) against real PostgreSQL and Valkey
 * containers — the pinned images from infra/compose.dev.yml. Requires Docker:
 * `pnpm test:integration` (runs in CI). Tests share state and run in order.
 */
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASE_ROLES } from '@formtools/config/env';
import { createDatabase, type DatabaseHandle } from '@formtools/db';
import { runMigrations } from '@formtools/db/migrate';
import { contactMessages } from '@formtools/db/schema';
import { seedDefaults } from '@formtools/db/seed';
import {
  startPostgres,
  startValkey,
  type PostgresService,
  type ValkeyService,
} from '@formtools/db/testing/containers';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@formtools/shared/cache-keys';
import { PROBLEM_CONTENT_TYPE } from '@formtools/shared/problem';
import { API_ROUTES } from '@formtools/shared/routes';
import { RATE_LIMIT_RULES } from '../src/http/rate-limit';
import {
  contactBody,
  postContact,
  readiness,
  readinessUntil,
  startApi,
  waitForLog,
  type ApiInstance,
  type Visitor,
} from './api-process';

let postgres: PostgresService | undefined;
let valkey: ValkeyService | undefined;
let database: DatabaseHandle | undefined;
let inspector: Redis | undefined;
const instances: ApiInstance[] = [];
/** Extra Valkey servers started by individual tests (stopped again in afterAll). */
const extraValkeys: ValkeyService[] = [];
/** Every client IP the tests send; none may appear in logs or Valkey keys. */
const sentIps: string[] = [];

function services(): {
  postgres: PostgresService;
  valkey: ValkeyService;
  database: DatabaseHandle;
  inspector: Redis;
} {
  if (
    postgres === undefined ||
    valkey === undefined ||
    database === undefined ||
    inspector === undefined
  ) {
    throw new Error('test services did not start');
  }
  return { postgres, valkey, database, inspector };
}

async function launch(name: string, valkeyUrl?: string): Promise<ApiInstance> {
  const instance = await startApi(name, {
    databaseUrl: services().postgres.appUrl,
    valkeyUrl: valkeyUrl ?? services().valkey.url,
  });
  instances.push(instance);
  return instance;
}

function visitor(ip: string, userAgent = 'integration-test-browser'): Visitor {
  sentIps.push(ip);
  return { ip, userAgent };
}

function storedMessages(email: string) {
  return services()
    .database.db.select()
    .from(contactMessages)
    .where(eq(contactMessages.email, email));
}

let api: ApiInstance;

beforeAll(async () => {
  [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
  await runMigrations({
    url: postgres.migratorUrl,
    appRole: DATABASE_ROLES.app,
    afterMigrate: seedDefaults,
  });
  database = createDatabase({ url: postgres.appUrl, applicationName: 'integration-test' });
  inspector = new Redis(valkey.url, { lazyConnect: true, maxRetriesPerRequest: 1 });
  await inspector.connect();
  api = await launch('a');
});

afterAll(async () => {
  for (const instance of instances) instance.kill();
  inspector?.disconnect();
  await database?.close();
  const started = [postgres, valkey, ...extraValkeys].filter((service) => service !== undefined);
  await Promise.all(started.map((service) => service.container.stop()));
});

describe('API against PostgreSQL and Valkey', () => {
  it('is live and ready', async () => {
    const health = await fetch(`${api.baseUrl}${API_ROUTES.healthz}`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', version: 'it-a' });
    expect(await readiness(api)).toEqual({
      status: 200,
      body: { status: 'ready', checks: { database: 'up', valkey: 'up' } },
    });
  });

  it('caches public settings and presets in Valkey with a TTL', async () => {
    const { inspector } = services();
    await inspector.del(CACHE_KEYS.publicSettings, CACHE_KEYS.publicPresets);
    for (const [path, key, ttl] of [
      [API_ROUTES.publicSettings, CACHE_KEYS.publicSettings, CACHE_TTL_SECONDS.publicSettings],
      [API_ROUTES.publicPresets, CACHE_KEYS.publicPresets, CACHE_TTL_SECONDS.publicPresets],
    ] as const) {
      const response = await fetch(`${api.baseUrl}${path}`);
      expect(response.status, path).toBe(200);
      const body: unknown = await response.json();
      const cached = await inspector.get(key);
      expect(cached, key).not.toBeNull();
      expect(JSON.parse(cached ?? 'null')).toEqual(body);
      const remaining = await inspector.ttl(key);
      expect(remaining).toBeGreaterThan(0);
      expect(remaining).toBeLessThanOrEqual(ttl);
    }
  });

  it('stores a contact message with the country but never the IP address', async () => {
    const email = 'stored@example.com';
    const response = await postContact(api, contactBody(email), visitor('198.51.100.10'));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    const rows = await storedMessages(email);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.country).toBe('IN');
    expect(JSON.stringify(rows)).not.toContain('198.51.100.10');
  });

  it('shares rate limits between API instances through Valkey', async () => {
    const second = await launch('b');
    const sameVisitor = visitor('203.0.113.77', 'shared-limit-browser');
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const target = attempt % 2 === 0 ? api : second;
      const response = await postContact(
        target,
        contactBody(`limit-${String(attempt)}@example.com`),
        sameVisitor,
      );
      statuses.push(response.status);
      if (response.status === 429) {
        expect(response.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
        expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(((await response.json()) as { code: string }).code).toBe('RATE_LIMITED');
      }
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);

    for (const rule of RATE_LIMIT_RULES.contact) {
      const keys = await services().inspector.keys(`${CACHE_KEYS.rateLimitPrefix(rule.name)}*`);
      expect(keys.length, rule.name).toBeGreaterThan(0);
      for (const key of keys) {
        const remaining = await services().inspector.pttl(key);
        expect(remaining).toBeGreaterThan(0);
        expect(remaining).toBeLessThanOrEqual(rule.windowMs);
      }
    }
    expect(await second.stop()).toBe(0);
  });

  it('shuts down gracefully on SIGTERM', async () => {
    const instance = await launch('c');
    expect(await instance.stop()).toBe(0);
    expect(instance.logs.map((line) => line.msg)).toContain('shutting down');
    const finished = instance.logs
      .filter((line) => line.msg === 'shutdown step finished')
      .map((line) => line.step);
    expect(finished).toEqual(['http', 'database', 'valkey']);
  });

  it('keeps serving settings and accepting messages while Valkey is down', async () => {
    const ownValkey = await startValkey();
    extraValkeys.push(ownValkey);
    const instance = await launch('d', ownValkey.url);
    expect((await readiness(instance)).status).toBe(200);
    await ownValkey.container.stop();

    expect(await readinessUntil(instance, (body) => body.checks.valkey === 'down')).toEqual({
      status: 503,
      body: { status: 'unavailable', checks: { database: 'up', valkey: 'down' } },
    });
    const settings = await fetch(`${instance.baseUrl}${API_ROUTES.publicSettings}`);
    expect(settings.status).toBe(200);
    const email = 'valkey-down@example.com';
    const response = await postContact(instance, contactBody(email), visitor('198.51.100.20'));
    expect(response.status).toBe(201);
    expect(await storedMessages(email)).toHaveLength(1);
    expect(await waitForLog(instance, 'valkey unavailable; continuing without it')).toBeDefined();
    // Shutdown must not wait for a QUIT that can never be sent.
    expect(await instance.stop()).toBe(0);
  });

  it('serves cached settings and reports a clear error while PostgreSQL is down', async () => {
    const before = await fetch(`${api.baseUrl}${API_ROUTES.publicSettings}`);
    const cachedBody: unknown = await before.json();
    await services().postgres.container.stop();

    expect(await readinessUntil(api, (body) => body.checks.database === 'down')).toEqual({
      status: 503,
      body: { status: 'unavailable', checks: { database: 'down', valkey: 'up' } },
    });
    const settings = await fetch(`${api.baseUrl}${API_ROUTES.publicSettings}`);
    expect(settings.status).toBe(200);
    expect(await settings.json()).toEqual(cachedBody);

    const response = await postContact(
      api,
      contactBody('postgres-down@example.com'),
      visitor('198.51.100.30'),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    const problem = (await response.json()) as Record<string, unknown>;
    expect(problem.code).toBe('DEPENDENCY_UNAVAILABLE');
    // Production problem documents never expose internals.
    expect(JSON.stringify(problem)).not.toMatch(/ECONNREFUSED|postgres|stack/i);
    expect(await api.stop()).toBe(0);
  });

  it('never wrote a client IP address to logs or Valkey keys', async () => {
    const keys = (await services().inspector.keys('*')).join('\n');
    for (const ip of sentIps) {
      expect(keys).not.toContain(ip);
      for (const instance of instances) expect(instance.output()).not.toContain(ip);
    }
  });
});
