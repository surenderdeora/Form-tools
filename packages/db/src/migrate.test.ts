/**
 * Exercises the node-postgres paths (runMigrations, createDatabase, the migrate CLI) over the
 * PostgreSQL wire protocol against PGlite (PostgreSQL 19) — no Docker needed. Login-role
 * separation and concurrent deploys are covered by the real-Postgres integration suite.
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SETTINGS_KEYS } from '@formtools/shared/schemas/settings';
import { createDatabase } from './client';
import { MIGRATIONS_FOLDER, runMigrations } from './migrate';
import { settings } from './schema/index';
import { seedDefaults } from './seed';

const run = promisify(execFile);
const PACKAGE_ROOT = fileURLToPath(new URL('..', import.meta.url));

let pglite: PGlite;
let server: PGLiteSocketServer;
let url: string;

beforeAll(async () => {
  pglite = new PGlite();
  await pglite.exec('create role formtools_app');
  server = new PGLiteSocketServer({ db: pglite, host: '127.0.0.1', port: 0 });
  await server.start();
  url = `postgres://migrator:unused@${server.getServerConn()}/postgres`;
});

afterAll(async () => {
  await server.stop();
  await pglite.close();
});

function journalEntries(): number {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: unknown[] };
  return journal.entries.length;
}

async function appliedMigrations(): Promise<number> {
  const result = await pglite.query<{ count: number }>(
    'select count(*)::int as count from drizzle.__drizzle_migrations',
  );
  return result.rows[0]?.count ?? -1;
}

describe('runMigrations over the wire protocol', () => {
  it('migrates, grants and seeds, and is idempotent', async () => {
    await runMigrations({ url, appRole: 'formtools_app', afterMigrate: seedDefaults });
    await runMigrations({ url, appRole: 'formtools_app' });
    expect(await appliedMigrations()).toBe(journalEntries());
    const grants = await pglite.query<{ privilege_type: string }>(
      `select privilege_type from information_schema.role_table_grants
       where grantee = 'formtools_app' and table_name = 'audit_log' order by privilege_type`,
    );
    expect(grants.rows.map((row) => row.privilege_type)).toEqual(['INSERT', 'SELECT']);
  });
});

describe('createDatabase', () => {
  it('queries through a pool and closes cleanly', async () => {
    const handle = createDatabase({ url, applicationName: 'test', maxConnections: 1 });
    await handle.ping();
    const rows = await handle.db.select({ key: settings.key }).from(settings);
    expect(rows).toHaveLength(SETTINGS_KEYS.length);
    await handle.close();
  });

  it('reports errors on idle connections instead of crashing the process', async () => {
    const lonely = new PGlite();
    const lonelyServer = new PGLiteSocketServer({ db: lonely, host: '127.0.0.1', port: 0 });
    await lonelyServer.start();
    const errors: Error[] = [];
    const handle = createDatabase({
      url: `postgres://app:unused@${lonelyServer.getServerConn()}/postgres`,
      applicationName: 'test',
      onPoolError: (error) => errors.push(error),
    });
    await handle.ping();
    await lonelyServer.stop();
    await expect.poll(() => errors.length, { timeout: 10_000 }).toBeGreaterThan(0);
    await handle.close();
    await lonely.close();
  });

  it('reports an unreachable database through ping()', async () => {
    const handle = createDatabase({
      url: 'postgres://nobody:nothing@127.0.0.1:1/none',
      applicationName: 'test',
      connectionTimeoutMs: 500,
    });
    await expect(handle.ping()).rejects.toThrow();
    await handle.close();
  });
});

describe('migrate CLI', () => {
  const cli = ['--import', 'tsx', 'src/cli/migrate.ts'];

  it('migrates with a valid environment', { timeout: 60_000 }, async () => {
    const { stdout } = await run(process.execPath, cli, {
      cwd: PACKAGE_ROOT,
      env: {
        ...process.env,
        MIGRATION_DATABASE_URL: url,
        APP_DB_USER: 'formtools_app',
        LOG_LEVEL: 'info',
      },
    });
    expect(stdout).toContain('database migrated and seeded');
  });

  it(
    'exits with a readable message and no secret values when the environment is invalid',
    {
      timeout: 60_000,
    },
    async () => {
      const secret = 'super-secret-password-value';
      const failure = await run(process.execPath, cli, {
        cwd: PACKAGE_ROOT,
        env: {
          ...process.env,
          MIGRATION_DATABASE_URL: `mysql://user:${secret}@localhost/db`,
          APP_DB_USER: '',
        },
      }).then(
        () => null,
        (error: unknown) => error as { code: number; stderr: string },
      );
      expect(failure?.code).toBe(1);
      expect(failure?.stderr).toContain('MIGRATION_DATABASE_URL');
      expect(failure?.stderr).toContain('APP_DB_USER: is required but not set');
      expect(failure?.stderr).not.toContain(secret);
    },
  );
});
