/** Server-side logging for the web app (the shared pino logger: redaction, JSON lines). */
import { createLogger, type Logger } from '@formtools/shared/server/logger';
import { renderEnv } from './env';

let logger: Logger | undefined;

export function log(): Logger {
  logger ??= createLogger({
    app: 'web',
    level: renderEnv().LOG_LEVEL,
    version: renderEnv().APP_VERSION,
  });
  return logger;
}
