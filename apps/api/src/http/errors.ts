/**
 * Central error handling (AGENTS.md §13): every failure becomes an RFC 9457 problem document.
 * Unknown errors are logged with their stack and answered as INTERNAL without internals.
 */
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, isAppError, type ErrorCode } from '@formtools/shared/errors';
import type { Logger } from '@formtools/shared/server/logger';
import { requestContext } from './context';
import { retryAfterOf, sendProblem } from './problem';
import { RequestValidationError } from './route';

/** body-parser error types (`err.type`) and the code each one maps to. */
const BODY_PARSER_ERRORS: Readonly<Record<string, ErrorCode>> = {
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'entity.parse.failed': 'BAD_REQUEST',
  'entity.verify.failed': 'BAD_REQUEST',
  'encoding.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'charset.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'request.aborted': 'BAD_REQUEST',
  'request.size.invalid': 'BAD_REQUEST',
  'parameters.too.many': 'PAYLOAD_TOO_LARGE',
};

function property(error: unknown, name: string): unknown {
  return typeof error === 'object' && error !== null && name in error
    ? (error as Record<string, unknown>)[name]
    : undefined;
}

/** Network errors and PostgreSQL connection/shutdown states (SQLSTATE classes 08 and 57P). */
const UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  '57P01',
  '57P02',
  '57P03',
]);
const UNAVAILABLE_MESSAGES = [
  'Connection terminated',
  'timeout exceeded when trying to connect',
  'Client has encountered a connection error',
];

/** True when the error (or any error in its cause chain) means a dependency is unreachable. */
export function isDependencyUnavailable(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth += 1) {
    const code = property(current, 'code');
    if (typeof code === 'string' && (UNAVAILABLE_CODES.has(code) || code.startsWith('08'))) {
      return true;
    }
    const message = property(current, 'message');
    if (
      typeof message === 'string' &&
      UNAVAILABLE_MESSAGES.some((fragment) => message.includes(fragment))
    ) {
      return true;
    }
    current = property(current, 'cause');
  }
  return false;
}

/** Maps framework errors (body parser, malformed URLs) to AppErrors; null when unknown. */
export function classifyError(error: unknown): AppError | null {
  if (isAppError(error)) return error;
  if (isDependencyUnavailable(error)) {
    return new AppError('DEPENDENCY_UNAVAILABLE', undefined, { cause: error });
  }
  const type = property(error, 'type');
  if (typeof type === 'string' && type in BODY_PARSER_ERRORS) {
    const code = BODY_PARSER_ERRORS[type];
    if (code !== undefined) return new AppError(code, undefined, { cause: error });
  }
  const status = property(error, 'status') ?? property(error, 'statusCode');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    // e.g. a URIError from a malformed percent-encoded path
    return new AppError(status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', undefined, { cause: error });
  }
  return null;
}

export function notFoundHandler(): RequestHandler {
  return (req, res) => {
    sendProblem(req, res, new AppError('NOT_FOUND'));
  };
}

export function errorHandler(logger: Logger, exposeDetails: boolean): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      // Too late for a problem document: let Express close the connection.
      next(error);
      return;
    }
    const { requestId } = requestContext(req);
    const known = classifyError(error);
    const appError = known ?? new AppError('INTERNAL', undefined, { cause: error });
    const level = appError.logLevel;
    if (known === null) {
      logger.error({ err: error, requestId }, 'unhandled error');
    } else if (level !== 'debug' && level !== 'info') {
      logger[level]({ err: appError, code: appError.code, requestId }, appError.message);
    }
    const retryAfterSeconds = retryAfterOf(appError);
    sendProblem(req, res, appError, {
      ...(error instanceof RequestValidationError ? { errors: error.fieldErrors } : {}),
      ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      // Outside production a developer sees the message; production never exposes internals.
      ...(exposeDetails && known !== null ? { detail: appError.message } : {}),
    });
  };
}
