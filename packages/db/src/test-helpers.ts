/** Test-only helpers: an in-process PostgreSQL 19 (PGlite) with all migrations applied. */
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { DATABASE_ROLES } from '@formtools/config/env';
import { grantAppPrivileges, MIGRATIONS_FOLDER } from './migrate';
import * as schema from './schema/index';
import { seedDefaults } from './seed';

export const TEST_APP_ROLE = DATABASE_ROLES.app;

export interface TestDatabase {
  readonly client: PGlite;
  readonly db: PgliteDatabase<typeof schema>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  await db.execute(sql`create role ${sql.identifier(TEST_APP_ROLE)}`);
  await grantAppPrivileges(db, TEST_APP_ROLE);
  await seedDefaults(db);
  return { client, db };
}

/** Message of the database error raised by `run` (Drizzle wraps driver errors in `cause`). */
export async function databaseError(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    return cause instanceof Error ? cause.message : String(cause);
  }
  return 'no error';
}

/** Runs one statement as the application role inside a rolled-back transaction. */
export async function asAppRole(client: PGlite, statement: string): Promise<string> {
  await client.exec(`begin; set local role ${TEST_APP_ROLE};`);
  try {
    await client.query(statement);
    return 'ok';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    await client.exec('rollback;');
  }
}
