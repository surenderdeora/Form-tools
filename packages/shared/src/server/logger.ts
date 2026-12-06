/**
 * The single logging module for Node processes (AGENTS.md §4). Structured JSON via pino; secrets,
 * cookies and credentials are redacted. Never log file names, file contents or raw IP addresses.
 */
import { pino, type Logger } from 'pino';

export type { Logger } from 'pino';

export const REDACT_PATHS: readonly string[] = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'req.headers["cf-connecting-ip"]',
  'req.headers["x-forwarded-for"]',
  'req.headers["x-real-ip"]',
  'req.remoteAddress',
  'res.headers["set-cookie"]',
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'secret',
  'totpCode',
  'recoveryCode',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.clientSecret',
  '*.apiToken',
  '*.totpSecret',
  '*.totpCode',
  '*.recoveryCode',
  '*.setupToken',
  '*.authorization',
  '*.cookie',
];

export interface LoggerOptions {
  readonly app: string;
  readonly level: string;
  readonly version: string;
}

export function createLogger(options: LoggerOptions): Logger {
  return pino({
    level: options.level,
    base: { app: options.app, version: options.version },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: [...REDACT_PATHS], censor: '[redacted]' },
    formatters: {
      level: (label) => ({ level: label }),
    },
  });
}
