/**
 * Real PostgreSQL 19 (the pinned image from infra/compose.dev.yml) with the real role init
 * script. Requires Docker: `pnpm test:integration` (runs in CI).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASE_ROLES } from '@formtools/config/env';
import { SETTINGS_KEYS } from '@formtools/shared/schemas/settings';
import { createDatabase } from './client';
import { MIGRATIONS_FOLDER, runMigrations } from './migrate';
import { settings } from './schema/index';
import { seedDefaults } from './seed';
import { startPostgres, type PostgresService } from './test-containers';

let postgres: PostgresService | undefined;

function service(): PostgresService {
  if (postgres === undefined) throw new Error('PostgreSQL container did not start');
  return postgres;
}

async function connect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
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
  postgres = await startPostgres();
});

afterAll(async () => {
  await postgres?.container.stop();
});

describe('migrations on PostgreSQL 19', () => {
  it('two concurrent deploys apply each migration exactly once', async () => {
    const options = {
      url: service().migratorUrl,
      appRole: DATABASE_ROLES.app,
      afterMigrate: seedDefaults,
    };
    await Promise.all([runMigrations(options), runMigrations(options)]);
    const journal = JSON.parse(
      readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
    ) as { entries: unknown[] };
    const owner = await connect(service().migratorUrl);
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
      url: service().appUrl,
      applicationName: 'integration-test',
    });
    await handle.ping();
    const rows = await handle.db.select({ key: settings.key }).from(settings);
    expect(rows).toHaveLength(SETTINGS_KEYS.length);
    await handle.close();
  });

  it('has DML only: no DDL, no history rewrites, no migration bookkeeping', async () => {
    const app = await connect(service().appUrl);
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
    await expect(connect(service().url(DATABASE_ROLES.app, 'wrong-password'))).rejects.toThrow(
      /password authentication failed/,
    );
  });
});
