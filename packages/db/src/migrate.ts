/**
 * Applies committed migrations as the migrator role (schema owner), then grants the app role
 * DML-only privileges (AGENTS.md §14: separate DB roles, least privilege).
 */
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Client } from 'pg';
import { AppError } from '@formtools/shared/errors';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Tables the app may only insert into and read (history must not be rewritten). */
export const APPEND_ONLY_TABLES = ['audit_log', 'login_events'] as const;

/** Serializes concurrent migration runs (e.g. two deploys) on one database. */
const MIGRATION_LOCK_KEY = 74_201_312;

const ROLE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

type AnyPgDatabase = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** Idempotent: safe to run after every migration. */
export async function grantAppPrivileges(db: AnyPgDatabase, appRole: string): Promise<void> {
  if (!ROLE_NAME.test(appRole)) {
    throw new AppError('INTERNAL', { reason: 'invalid application role name' });
  }
  const role = sql.identifier(appRole);
  await db.execute(sql`revoke create on schema public from public`);
  await db.execute(sql`grant usage on schema public to ${role}`);
  await db.execute(
    sql`grant select, insert, update, delete on all tables in schema public to ${role}`,
  );
  await db.execute(sql`grant usage, select on all sequences in schema public to ${role}`);
  await db.execute(
    sql`alter default privileges in schema public grant select, insert, update, delete on tables to ${role}`,
  );
  await db.execute(
    sql`alter default privileges in schema public grant usage, select on sequences to ${role}`,
  );
  for (const table of APPEND_ONLY_TABLES) {
    await db.execute(sql`revoke update, delete, truncate on ${sql.identifier(table)} from ${role}`);
  }
}

export interface RunMigrationsOptions {
  /** Connection string of the migrator role. */
  readonly url: string;
  readonly appRole: string;
  /** Runs inside the migration lock after migrations and grants (e.g. seeding defaults). */
  readonly afterMigrate?: (db: AnyPgDatabase) => Promise<void>;
}

export async function runMigrations(options: RunMigrationsOptions): Promise<void> {
  const client = new Client({ connectionString: options.url, application_name: 'migrate' });
  await client.connect();
  try {
    const db = drizzle({ client });
    // Advisory locks belong to the session, so everything runs on this single connection.
    await db.execute(sql`select pg_advisory_lock(${MIGRATION_LOCK_KEY})`);
    try {
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
      await grantAppPrivileges(db, options.appRole);
      if (options.afterMigrate) await options.afterMigrate(db);
    } finally {
      await db.execute(sql`select pg_advisory_unlock(${MIGRATION_LOCK_KEY})`);
    }
  } finally {
    await client.end();
  }
}
