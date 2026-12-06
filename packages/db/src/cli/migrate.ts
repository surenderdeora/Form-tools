/**
 * `pnpm db:migrate` / the `migrate` container: applies migrations, grants app privileges and
 * seeds defaults. Idempotent; deploys run it before starting the new API and worker.
 */
import { loadEnvOrExit, migrateEnvSchema } from '@formtools/config/env';
import { createLogger } from '@formtools/shared/server/logger';
import { runMigrations } from '../migrate';
import { seedDefaults } from '../seed';

const env = loadEnvOrExit(migrateEnvSchema, 'migrate');
const logger = createLogger({ app: 'migrate', level: env.LOG_LEVEL, version: env.APP_VERSION });

try {
  await runMigrations({
    url: env.MIGRATION_DATABASE_URL,
    appRole: env.APP_DB_USER,
    afterMigrate: seedDefaults,
  });
  logger.info('database migrated and seeded');
} catch (error) {
  logger.fatal({ err: error }, 'database migration failed');
  process.exitCode = 1;
}
