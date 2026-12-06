/** Connection factory for the API and worker (app role, DML only). */
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema/index';

export type Schema = typeof schema;

/** Any Drizzle Postgres database with this schema (node-postgres in apps, PGlite in tests). */
export type Database = PgDatabase<PgQueryResultHKT, Schema>;

export interface DatabaseOptions {
  readonly url: string;
  /** Shown in `pg_stat_activity` (e.g. "api", "worker"). */
  readonly applicationName: string;
  readonly maxConnections?: number;
  readonly statementTimeoutMs?: number;
  readonly idleTimeoutMs?: number;
  readonly connectionTimeoutMs?: number;
  /** Called for errors on idle pooled connections (e.g. the database restarted). */
  readonly onPoolError?: (error: Error) => void;
}

export interface DatabaseHandle {
  readonly db: NodePgDatabase<Schema>;
  /** Resolves when a trivial query succeeds (readiness probes). */
  ping(): Promise<void>;
  /** Drains the pool (graceful shutdown). */
  close(): Promise<void>;
}

export function createDatabase(options: DatabaseOptions): DatabaseHandle {
  const pool = new Pool({
    connectionString: options.url,
    application_name: options.applicationName,
    max: options.maxConnections ?? 10,
    idleTimeoutMillis: options.idleTimeoutMs ?? 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? 5_000,
    statement_timeout: options.statementTimeoutMs ?? 15_000,
  });
  // Without a listener, an error on an idle client would crash the process.
  pool.on('error', (error) => {
    options.onPoolError?.(error);
  });
  const db = drizzle({ client: pool, schema });
  return {
    db,
    async ping() {
      await pool.query('select 1');
    },
    async close() {
      await pool.end();
    },
  };
}
