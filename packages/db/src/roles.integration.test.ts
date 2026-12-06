/**
 * Real PostgreSQL 19 (the pinned image from infra/compose.dev.yml) with the real role init
 * script. Requires Docker: `pnpm test:integration` (runs in CI).
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SETTINGS_KEYS } from '@formtools/shared/schemas/settings';
import { createDatabase } from './client';
import { MIGRATIONS_FOLDER, runMigrations } from './migrate';
import { settings } from './schema/index';
import { seedDefaults } from './seed';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** The image reference (tag@digest) used by a service in infra/compose.dev.yml. */
function composeImage(service: string): string {
  const lines = readFileSync(join(REPO_ROOT, 'infra', 'compose.dev.yml'), 'utf8').split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${service}:`);
  const image = lines.slice(start + 1).find((line) => line.trimStart().startsWith('image:'));
  if (start < 0 || image === undefined) throw new Error(`no image for service ${service}`);
  return image.trim().slice('image:'.length).trim();
}

const password = (): string => randomBytes(24).toString('hex');
const passwords = { superuser: password(), migrator: password(), app: password() };

let container: StartedTestContainer | undefined;

function url(user: string, secret: string): string {
  if (container === undefined) throw new Error('PostgreSQL container did not start');
  return `postgres://${user}:${secret}@${container.getHost()}:${String(container.getMappedPort(5432))}/formtools`;
}

async function connectAs(user: string, secret: string): Promise<Client> {
  const client = new Client({ connectionString: url(user, secret) });
  await client.connect();
  return client;
}

async function errorOf(client: Client, statement: string): Promise<string> {
  try {
    await client.query(statement);
    return 'ok';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

beforeAll(async () => {
  container = await new GenericContainer(composeImage('postgres'))
    .withEnvironment({
      POSTGRES_DB: 'formtools',
      POSTGRES_USER: 'postgres',
      POSTGRES_PASSWORD: passwords.superuser,
      POSTGRES_INITDB_ARGS: '--auth-host=scram-sha-256',
      POSTGRES_MIGRATOR_PASSWORD: passwords.migrator,
      POSTGRES_APP_PASSWORD: passwords.app,
    })
    .withCopyFilesToContainer([
      {
        source: join(REPO_ROOT, 'infra', 'postgres', 'init', '10-roles.sh'),
        target: '/docker-entrypoint-initdb.d/10-roles.sh',
        mode: 0o755,
      },
    ])
    .withExposedPorts(5432)
    // The image starts a temporary server for init scripts, then the real one.
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .withStartupTimeout(180_000)
    .start();
});

afterAll(async () => {
  await container?.stop();
});

describe('migrations on PostgreSQL 19', () => {
  it('two concurrent deploys apply each migration exactly once', async () => {
    const migrator = url('formtools_migrator', passwords.migrator);
    await Promise.all([
      runMigrations({ url: migrator, appRole: 'formtools_app', afterMigrate: seedDefaults }),
      runMigrations({ url: migrator, appRole: 'formtools_app', afterMigrate: seedDefaults }),
    ]);
    const journal = JSON.parse(
      readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
    ) as { entries: unknown[] };
    const owner = await connectAs('formtools_migrator', passwords.migrator);
    const applied = await owner.query<{ count: number }>(
      'select count(*)::int as count from drizzle.__drizzle_migrations',
    );
    await owner.end();
    expect(applied.rows[0]?.count).toBe(journal.entries.length);
  });
});

describe('application role on PostgreSQL 19', () => {
  it('reads and writes through the connection factory', async () => {
    const handle = createDatabase({
      url: url('formtools_app', passwords.app),
      applicationName: 'integration-test',
    });
    await handle.ping();
    const rows = await handle.db.select({ key: settings.key }).from(settings);
    expect(rows).toHaveLength(SETTINGS_KEYS.length);
    await handle.close();
  });

  it('has DML only: no DDL, no history rewrites, no migration bookkeeping', async () => {
    const app = await connectAs('formtools_app', passwords.app);
    expect(
      await errorOf(app, `insert into audit_log (action, target_type) values ('test.run', 'test')`),
    ).toBe('ok');
    expect(await errorOf(app, 'create table attacker (id int)')).toContain('permission denied');
    expect(await errorOf(app, 'drop table settings')).toContain('must be owner');
    expect(await errorOf(app, 'delete from audit_log')).toContain('permission denied');
    expect(await errorOf(app, 'truncate login_events')).toContain('permission denied');
    expect(await errorOf(app, 'select 1 from drizzle.__drizzle_migrations')).toContain(
      'permission denied',
    );
    await app.end();
  });

  it('cannot log in without the right password', async () => {
    await expect(connectAs('formtools_app', 'wrong-password')).rejects.toThrow(
      /password authentication failed/,
    );
  });
});
