/**
 * API entry point: validates the environment, connects to PostgreSQL and Valkey, serves HTTP
 * and shuts down gracefully (AGENTS.md §13). The API starts even when Valkey or PostgreSQL is
 * temporarily down; `/readyz` reports it and requests degrade instead of crashing.
 */
import { createServer } from 'node:http';
import { apiEnvSchema, loadEnvOrExit } from '@formtools/config/env';
import { createDatabase } from '@formtools/db';
import { createHttpClient } from '@formtools/shared/http';
import { closeHttpServer, installLifecycle } from '@formtools/shared/server/lifecycle';
import { createLogger } from '@formtools/shared/server/logger';
import { createApp } from './app';
import { createClientKeyer } from './http/client-ip';
import { valkeyStoreFactory } from './http/rate-limit';
import { createValkeyCache } from './infra/cache';
import { createSecretBox } from './infra/crypto';
import { closeValkey, createValkey, waitForValkey } from './infra/valkey';
import { createTurnstileClient } from './modules/contact/turnstile';

const SHUTDOWN_TIMEOUT_MS = 10_000;
const HTTP_DRAIN_MS = 8_000;

const env = loadEnvOrExit(apiEnvSchema, 'api');
const logger = createLogger({ app: 'api', level: env.LOG_LEVEL, version: env.APP_VERSION });

const database = createDatabase({
  url: env.DATABASE_URL,
  applicationName: 'api',
  onPoolError: (error) => {
    logger.warn({ err: error }, 'idle database connection failed');
  },
});
const valkey = createValkey({ url: env.VALKEY_URL, logger, connectionName: 'api' });

const { app } = createApp({
  env,
  logger,
  db: database.db,
  cache: createValkeyCache(valkey, logger),
  secretBox: createSecretBox(env.ENCRYPTION_KEYS),
  rateLimitStore: valkeyStoreFactory(valkey),
  clientKeyer: createClientKeyer(env.ENCRYPTION_KEYS.active.key),
  probes: {
    database: () => database.ping(),
    valkey: async () => {
      await valkey.ping();
    },
  },
  turnstile: createTurnstileClient(
    createHttpClient({ name: 'turnstile', timeoutMs: 5_000, retries: 2 }),
  ),
});

const server = createServer(app);
// Keep-alive must outlive the reverse proxy's idle timeout so Caddy never reuses a closed socket.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

installLifecycle({
  logger,
  timeoutMs: SHUTDOWN_TIMEOUT_MS,
  steps: () => [
    { name: 'http', run: () => closeHttpServer(server, HTTP_DRAIN_MS) },
    { name: 'database', run: () => database.close() },
    { name: 'valkey', run: () => closeValkey(valkey) },
  ],
});

if (!(await waitForValkey(valkey, 3_000))) {
  logger.warn('starting without Valkey; cache and rate limits degrade until it is reachable');
}

server.on('error', (error) => {
  logger.fatal({ err: error }, 'http server failed');
  logger.flush(() => process.exit(1));
});
server.listen(env.API_PORT, env.API_HOST, () => {
  logger.info({ host: env.API_HOST, port: env.API_PORT }, 'api listening');
});
