/**
 * Request logging with pino-http. Only the method, path (no query string), status and timing are
 * logged — never headers, bodies, cookies or IP addresses (AGENTS.md §11, §13).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pinoHttp } from 'pino-http';
import { API_ROUTES } from '@formtools/shared/routes';
import type { Logger } from '@formtools/shared/server/logger';
import { requestContext } from './context';

/** High-volume endpoints whose successful requests are logged at debug level only. */
const QUIET_PATHS: ReadonlySet<string> = new Set([
  API_ROUTES.events,
  API_ROUTES.eventsPing,
  API_ROUTES.healthz,
  API_ROUTES.readyz,
]);

function pathOf(url: string | undefined): string {
  if (url === undefined) return '';
  const queryStart = url.indexOf('?');
  return queryStart === -1 ? url : url.slice(0, queryStart);
}

export function httpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => requestContext(req).requestId,
    customLogLevel: (req: IncomingMessage, res: ServerResponse, error?: Error) => {
      if (error !== undefined || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'info';
      return QUIET_PATHS.has(pathOf(req.url)) ? 'debug' : 'info';
    },
    customSuccessMessage: (req, res) =>
      `${req.method ?? 'UNKNOWN'} ${pathOf(req.url)} ${String(res.statusCode)}`,
    customErrorMessage: (req, res) =>
      `${req.method ?? 'UNKNOWN'} ${pathOf(req.url)} ${String(res.statusCode)}`,
    serializers: {
      req: (req: { id?: unknown; method?: string; url?: string }) => ({
        id: req.id,
        method: req.method,
        path: pathOf(req.url),
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
    },
    wrapSerializers: false,
  });
}
