/**
 * Builds the local development `.env` (repository root). Every secret is random; the result is
 * validated with the same zod schemas the apps use at boot, so a fresh `.env` always starts.
 */
import { join } from 'node:path';
import { ENV_SCHEMAS, parseEnv } from '@formtools/config/env';
import type { EnvEntry } from './env-file';
import {
  encryptionKeyEntry,
  randomBase64Url,
  randomHex,
  randomLowerAlnum,
  systemRandom,
  type RandomSource,
} from './secrets';

/** Fixed role and database names created by infra/postgres/init/10-roles.sh. */
export const DATABASE_NAME = 'formtools';
export const MIGRATOR_ROLE = 'formtools_migrator';
export const APP_ROLE = 'formtools_app';

/**
 * Host ports for local development. PostgreSQL and Valkey use non-standard host ports so they
 * never collide with a database server already installed on the developer's machine (ADR-0022).
 */
export const DEV_PORTS = { web: 3000, api: 4000, postgres: 55432, valkey: 56379 } as const;

export interface DevEnvOptions {
  /** Absolute repository root; local data folders live under `<root>/.data`. */
  readonly repoRoot: string;
  readonly random?: RandomSource;
}

function toPosix(path: string): string {
  return path.replaceAll('\\', '/');
}

export function buildDevEnv(options: DevEnvOptions): EnvEntry[] {
  const random = options.random ?? systemRandom;
  const postgresAppPassword = randomHex(32, random);
  const postgresMigratorPassword = randomHex(32, random);
  const valkeyPassword = randomHex(32, random);
  const dataDir = join(options.repoRoot, '.data');
  const host = '127.0.0.1';

  return [
    { key: 'NODE_ENV', value: 'development', comment: ['Runtime'] },
    { key: 'LOG_LEVEL', value: 'debug' },
    { key: 'APP_VERSION', value: 'dev' },
    {
      key: 'SITE_URL',
      value: `http://localhost:${String(DEV_PORTS.web)}`,
      comment: ['Public origin of the site (https://your-domain in production)'],
    },
    { key: 'API_INTERNAL_URL', value: `http://${host}:${String(DEV_PORTS.api)}` },
    { key: 'WEB_INTERNAL_URL', value: `http://${host}:${String(DEV_PORTS.web)}` },
    { key: 'API_HOST', value: host },
    { key: 'API_PORT', value: String(DEV_PORTS.api) },
    { key: 'TRUST_PROXY', value: 'loopback' },
    {
      key: 'ADMIN_PATH',
      value: randomLowerAlnum(24, random),
      comment: ['Secret admin URL prefix: open http://localhost:3000/<ADMIN_PATH>'],
    },
    {
      key: 'SETUP_TOKEN',
      value: randomBase64Url(32, random),
      comment: ['One-time token for the first-run setup page'],
    },
    { key: 'REVALIDATE_SECRET', value: randomBase64Url(48, random), comment: ['Secrets'] },
    { key: 'ENCRYPTION_KEYS', value: encryptionKeyEntry('k1', random) },
    {
      key: 'POSTGRES_PASSWORD',
      value: randomHex(32, random),
      comment: ['Container passwords (infra/compose.dev.yml)'],
    },
    { key: 'POSTGRES_MIGRATOR_PASSWORD', value: postgresMigratorPassword },
    { key: 'POSTGRES_APP_PASSWORD', value: postgresAppPassword },
    { key: 'VALKEY_PASSWORD', value: valkeyPassword },
    {
      key: 'DATABASE_URL',
      value: `postgres://${APP_ROLE}:${postgresAppPassword}@${host}:${String(DEV_PORTS.postgres)}/${DATABASE_NAME}`,
      comment: ['Connections'],
    },
    {
      key: 'MIGRATION_DATABASE_URL',
      value: `postgres://${MIGRATOR_ROLE}:${postgresMigratorPassword}@${host}:${String(DEV_PORTS.postgres)}/${DATABASE_NAME}`,
    },
    { key: 'APP_DB_USER', value: APP_ROLE },
    {
      key: 'VALKEY_URL',
      value: `redis://default:${valkeyPassword}@${host}:${String(DEV_PORTS.valkey)}/0`,
    },
    {
      key: 'MEDIA_DIR',
      value: toPosix(join(dataDir, 'media')),
      comment: ['Local folders (created by setup)'],
    },
    { key: 'BACKUP_TRIGGER_DIR', value: toPosix(join(dataDir, 'backup-triggers')) },
  ];
}

/** Throws EnvValidationError (listing every problem) unless every app accepts the values. */
export function validateDevEnv(entries: readonly EnvEntry[]): void {
  const source = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));
  for (const [name, schema] of Object.entries(ENV_SCHEMAS)) parseEnv(schema, name, source);
}

/** Folders the dev environment expects to exist. */
export function devDataDirs(entries: readonly EnvEntry[]): string[] {
  return entries
    .filter((entry) => entry.key === 'MEDIA_DIR' || entry.key === 'BACKUP_TRIGGER_DIR')
    .map((entry) => entry.value);
}
