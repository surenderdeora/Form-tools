/**
 * Docker-backed services for integration suites: the pinned PostgreSQL and Valkey images from
 * infra/compose.dev.yml, configured like development (role init script, password, noeviction).
 * Requires Docker; CI runs these suites on every push (`pnpm test:integration`).
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { DATABASE_NAME, DATABASE_ROLES } from '@formtools/config/env';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const POSTGRES_PORT = 5432;
const VALKEY_PORT = 6379;

/** The image reference (tag@digest) used by a service in infra/compose.dev.yml. */
export function composeImage(service: string): string {
  const lines = readFileSync(join(REPO_ROOT, 'infra', 'compose.dev.yml'), 'utf8').split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${service}:`);
  const image =
    start < 0
      ? undefined
      : lines.slice(start + 1).find((line) => line.trimStart().startsWith('image:'));
  if (image === undefined) {
    throw new Error(`infra/compose.dev.yml has no image for service "${service}"`);
  }
  return image.trim().slice('image:'.length).trim();
}

const randomPassword = (): string => randomBytes(24).toString('hex');

export interface PostgresService {
  readonly container: StartedTestContainer;
  readonly passwords: {
    readonly superuser: string;
    readonly migrator: string;
    readonly app: string;
  };
  /** Connection URL for any role and password (for example a deliberately wrong password). */
  url(user: string, password: string): string;
  /** The migrator role: owns the schema and runs migrations. */
  readonly migratorUrl: string;
  /** The application role: DML only. */
  readonly appUrl: string;
}

/** PostgreSQL with the real role init script (infra/postgres/init/10-roles.sh). */
export async function startPostgres(): Promise<PostgresService> {
  const passwords = {
    superuser: randomPassword(),
    migrator: randomPassword(),
    app: randomPassword(),
  };
  const container = await new GenericContainer(composeImage('postgres'))
    .withEnvironment({
      POSTGRES_DB: DATABASE_NAME,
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
    .withExposedPorts(POSTGRES_PORT)
    // The image starts a temporary server for init scripts, then the real one.
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .withStartupTimeout(180_000)
    .start();
  const url = (user: string, password: string): string =>
    `postgres://${user}:${password}@${container.getHost()}:${String(container.getMappedPort(POSTGRES_PORT))}/${DATABASE_NAME}`;
  return {
    container,
    passwords,
    url,
    migratorUrl: url(DATABASE_ROLES.migrator, passwords.migrator),
    appUrl: url(DATABASE_ROLES.app, passwords.app),
  };
}

export interface ValkeyService {
  readonly container: StartedTestContainer;
  /** Same shape as VALKEY_URL in `.env` (`redis://default:<password>@host:port/0`). */
  readonly url: string;
}

/** Valkey with a password and the eviction policy BullMQ requires (ADR-0011). */
export async function startValkey(): Promise<ValkeyService> {
  const password = randomPassword();
  const container = await new GenericContainer(composeImage('valkey'))
    .withCommand([
      'valkey-server',
      '--requirepass',
      password,
      '--maxmemory-policy',
      'noeviction',
      '--appendonly',
      'no',
    ])
    .withExposedPorts(VALKEY_PORT)
    .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
    .withStartupTimeout(120_000)
    .start();
  return {
    container,
    url: `redis://default:${password}@${container.getHost()}:${String(container.getMappedPort(VALKEY_PORT))}/0`,
  };
}
