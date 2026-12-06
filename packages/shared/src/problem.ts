/**
 * RFC 9457 problem details shared by the API (producer) and the web app (consumer).
 * Content type: application/problem+json.
 */
import { z } from 'zod';
import { AppError, ERROR_CODE_LIST, type ErrorCode, isErrorCode } from './errors';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export const problemFieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});
export type ProblemFieldError = z.infer<typeof problemFieldErrorSchema>;

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: z.enum(ERROR_CODE_LIST),
  detail: z.string(),
  requestId: z.string(),
  errors: z.array(problemFieldErrorSchema).optional(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type Problem = z.infer<typeof problemSchema>;

/** Stable machine-readable problem type URI for a code. */
export function problemType(code: ErrorCode): string {
  return `urn:formtools:problem:${code.toLowerCase().replaceAll('_', '-')}`;
}

const TITLES: Readonly<Partial<Record<number, string>>> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  413: 'Content Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  499: 'Client Closed Request',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function statusTitle(status: number): string {
  return TITLES[status] ?? 'Error';
}

/**
 * Builds the problem document for an AppError. `detail` is a short English developer message;
 * user-facing text is always looked up from `errors.<code>` in the message catalogs.
 */
export function toProblem(
  error: AppError,
  requestId: string,
  options: {
    readonly detail?: string;
    readonly errors?: readonly ProblemFieldError[];
    readonly retryAfterSeconds?: number;
  } = {},
): Problem {
  const status = error.httpStatus;
  const problem: Problem = {
    type: problemType(error.code),
    title: statusTitle(status),
    status,
    code: error.code,
    detail: options.detail ?? statusTitle(status),
    requestId,
  };
  if (options.errors !== undefined && options.errors.length > 0) {
    problem.errors = [...options.errors];
  }
  if (options.retryAfterSeconds !== undefined) {
    problem.retryAfterSeconds = options.retryAfterSeconds;
  }
  return problem;
}

/** Parses an unknown response body into an AppError (used by the web app's API client). */
export function problemToAppError(body: unknown, fallbackStatus: number): AppError {
  const parsed = problemSchema.safeParse(body);
  if (parsed.success) {
    const details =
      parsed.data.retryAfterSeconds === undefined
        ? undefined
        : { retryAfterSeconds: parsed.data.retryAfterSeconds };
    return new AppError(parsed.data.code, details, { message: parsed.data.detail });
  }
  if (typeof body === 'object' && body !== null && 'code' in body && isErrorCode(body.code)) {
    return new AppError(body.code);
  }
  if (fallbackStatus === 429) return new AppError('RATE_LIMITED');
  if (fallbackStatus === 503) return new AppError('DEPENDENCY_UNAVAILABLE');
  if (fallbackStatus >= 500) return new AppError('UPSTREAM_FAILED');
  return new AppError('BAD_REQUEST');
}
