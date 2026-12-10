/**
 * Central error catalog (AGENTS.md §4). Every failure in the system is an `AppError` with one of
 * these codes. User-facing text never comes from here: it comes from the i18n key
 * (`errors.<CODE>` in packages/shared/src/i18n/messages/*.json), which always explains what
 * happened and how to fix it.
 */

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug';

export interface ErrorSpec {
  /** HTTP status used when the error crosses the API boundary. */
  readonly httpStatus: number;
  /** Message catalog key (EN + HI). */
  readonly i18nKey: `errors.${string}`;
  /** Whether repeating the same action later can succeed. */
  readonly retryable: boolean;
  /** Level used when the error is logged. */
  readonly logLevel: LogLevel;
}

function spec(code: string, httpStatus: number, retryable: boolean, logLevel: LogLevel): ErrorSpec {
  return { httpStatus, i18nKey: `errors.${code}`, retryable, logLevel };
}

export const ERROR_CODES = {
  // Request / API
  VALIDATION_FAILED: spec('VALIDATION_FAILED', 400, false, 'info'),
  BAD_REQUEST: spec('BAD_REQUEST', 400, false, 'info'),
  UNAUTHENTICATED: spec('UNAUTHENTICATED', 401, false, 'info'),
  SESSION_EXPIRED: spec('SESSION_EXPIRED', 401, false, 'info'),
  INVALID_CREDENTIALS: spec('INVALID_CREDENTIALS', 401, false, 'warn'),
  MFA_REQUIRED: spec('MFA_REQUIRED', 401, false, 'info'),
  MFA_INVALID: spec('MFA_INVALID', 401, false, 'warn'),
  ACCOUNT_LOCKED: spec('ACCOUNT_LOCKED', 429, true, 'warn'),
  FORBIDDEN: spec('FORBIDDEN', 403, false, 'warn'),
  CSRF_INVALID: spec('CSRF_INVALID', 403, false, 'warn'),
  SETUP_TOKEN_INVALID: spec('SETUP_TOKEN_INVALID', 403, false, 'warn'),
  SETUP_ALREADY_COMPLETED: spec('SETUP_ALREADY_COMPLETED', 409, false, 'info'),
  TURNSTILE_FAILED: spec('TURNSTILE_FAILED', 400, true, 'info'),
  NOT_FOUND: spec('NOT_FOUND', 404, false, 'info'),
  METHOD_NOT_ALLOWED: spec('METHOD_NOT_ALLOWED', 405, false, 'info'),
  CONFLICT: spec('CONFLICT', 409, false, 'info'),
  PRESET_TRANSITION_INVALID: spec('PRESET_TRANSITION_INVALID', 409, false, 'info'),
  REDIRECT_LOOP: spec('REDIRECT_LOOP', 409, false, 'info'),
  INTEGRATION_NOT_CONFIGURED: spec('INTEGRATION_NOT_CONFIGURED', 409, false, 'info'),
  PAYLOAD_TOO_LARGE: spec('PAYLOAD_TOO_LARGE', 413, false, 'info'),
  UNSUPPORTED_MEDIA_TYPE: spec('UNSUPPORTED_MEDIA_TYPE', 415, false, 'info'),
  MEDIA_INVALID: spec('MEDIA_INVALID', 415, false, 'info'),
  MEDIA_TOO_LARGE: spec('MEDIA_TOO_LARGE', 413, false, 'info'),
  RATE_LIMITED: spec('RATE_LIMITED', 429, true, 'info'),
  INTERNAL: spec('INTERNAL', 500, true, 'error'),
  UPSTREAM_FAILED: spec('UPSTREAM_FAILED', 502, true, 'warn'),
  UPSTREAM_TIMEOUT: spec('UPSTREAM_TIMEOUT', 504, true, 'warn'),
  CIRCUIT_OPEN: spec('CIRCUIT_OPEN', 503, true, 'warn'),
  DEPENDENCY_UNAVAILABLE: spec('DEPENDENCY_UNAVAILABLE', 503, true, 'error'),
  MAINTENANCE: spec('MAINTENANCE', 503, true, 'info'),

  // Files and tools (browser-side; never logged with file names or contents)
  FILE_EMPTY: spec('FILE_EMPTY', 400, false, 'info'),
  FILE_TOO_LARGE: spec('FILE_TOO_LARGE', 413, false, 'info'),
  /** Several files that one result is made from are too large together. */
  FILES_TOO_LARGE: spec('FILES_TOO_LARGE', 413, false, 'info'),
  FILE_TYPE_UNSUPPORTED: spec('FILE_TYPE_UNSUPPORTED', 415, false, 'info'),
  FILE_CORRUPT: spec('FILE_CORRUPT', 400, false, 'info'),
  HEIC_UNSUPPORTED: spec('HEIC_UNSUPPORTED', 415, false, 'info'),
  IMAGE_TOO_SMALL: spec('IMAGE_TOO_SMALL', 400, false, 'info'),
  SIGNATURE_NOT_FOUND: spec('SIGNATURE_NOT_FOUND', 422, false, 'info'),
  TEXT_TOO_LONG: spec('TEXT_TOO_LONG', 422, false, 'info'),
  CANVAS_LIMIT: spec('CANVAS_LIMIT', 400, false, 'warn'),
  TARGET_SIZE_UNREACHABLE: spec('TARGET_SIZE_UNREACHABLE', 422, false, 'info'),
  PNG_TARGET_UNREACHABLE: spec('PNG_TARGET_UNREACHABLE', 422, false, 'info'),
  WEBP_UNSUPPORTED: spec('WEBP_UNSUPPORTED', 415, false, 'info'),
  PDF_ENCRYPTED: spec('PDF_ENCRYPTED', 422, false, 'info'),
  PDF_CORRUPT: spec('PDF_CORRUPT', 400, false, 'info'),
  PDF_TARGET_UNREACHABLE: spec('PDF_TARGET_UNREACHABLE', 422, false, 'info'),
  PDF_PAGE_RANGE_INVALID: spec('PDF_PAGE_RANGE_INVALID', 400, false, 'info'),
  PDF_RENDERER_UNSUPPORTED: spec('PDF_RENDERER_UNSUPPORTED', 501, false, 'info'),
  FONT_LOAD_FAILED: spec('FONT_LOAD_FAILED', 500, true, 'warn'),
  DATE_INVALID: spec('DATE_INVALID', 400, false, 'info'),
  DATE_ORDER_INVALID: spec('DATE_ORDER_INVALID', 400, false, 'info'),
  CGPA_OUT_OF_RANGE: spec('CGPA_OUT_OF_RANGE', 400, false, 'info'),
  INPUT_INVALID: spec('INPUT_INVALID', 400, false, 'info'),
  PROCESSING_CANCELLED: spec('PROCESSING_CANCELLED', 499, true, 'debug'),
  PROCESSING_FAILED: spec('PROCESSING_FAILED', 500, true, 'warn'),
  ZIP_FAILED: spec('ZIP_FAILED', 500, true, 'warn'),
  CLIPBOARD_UNAVAILABLE: spec('CLIPBOARD_UNAVAILABLE', 400, false, 'debug'),
} as const satisfies Record<string, ErrorSpec>;

export type ErrorCode = keyof typeof ERROR_CODES;

/**
 * The codes tool pages explain in the browser: the engine's and the workspace's own. Their
 * messages are passed to the page (ADR-0064); any other code shows as PROCESSING_FAILED.
 */
export const TOOL_ERROR_CODES = [
  'FILE_EMPTY',
  'FILE_TOO_LARGE',
  'FILES_TOO_LARGE',
  'FILE_TYPE_UNSUPPORTED',
  'FILE_CORRUPT',
  'HEIC_UNSUPPORTED',
  'IMAGE_TOO_SMALL',
  'SIGNATURE_NOT_FOUND',
  'TEXT_TOO_LONG',
  'CANVAS_LIMIT',
  'TARGET_SIZE_UNREACHABLE',
  'PNG_TARGET_UNREACHABLE',
  'WEBP_UNSUPPORTED',
  'PDF_ENCRYPTED',
  'PDF_CORRUPT',
  'PDF_TARGET_UNREACHABLE',
  'PDF_PAGE_RANGE_INVALID',
  'PDF_RENDERER_UNSUPPORTED',
  'FONT_LOAD_FAILED',
  'DATE_INVALID',
  'DATE_ORDER_INVALID',
  'CGPA_OUT_OF_RANGE',
  'INPUT_INVALID',
  'PROCESSING_CANCELLED',
  'PROCESSING_FAILED',
  'ZIP_FAILED',
  'CLIPBOARD_UNAVAILABLE',
] as const satisfies readonly ErrorCode[];
export type ToolErrorCode = (typeof TOOL_ERROR_CODES)[number];

export function isToolErrorCode(value: unknown): value is ToolErrorCode {
  return (TOOL_ERROR_CODES as readonly unknown[]).includes(value);
}

export const ERROR_CODE_LIST = Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]];

/** Values interpolated into the translated message (never personal data or file contents). */
export type ErrorDetails = Readonly<Record<string, string | number | boolean>>;

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_CODES, value);
}

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: ErrorCode;
  readonly details: ErrorDetails | undefined;

  constructor(
    code: ErrorCode,
    details?: ErrorDetails,
    options?: { readonly cause?: unknown; readonly message?: string },
  ) {
    super(options?.message ?? code, options?.cause === undefined ? {} : { cause: options.cause });
    this.code = code;
    this.details = details;
  }

  get spec(): ErrorSpec {
    return ERROR_CODES[this.code];
  }

  get httpStatus(): number {
    return this.spec.httpStatus;
  }

  get retryable(): boolean {
    return this.spec.retryable;
  }

  get i18nKey(): ErrorSpec['i18nKey'] {
    return this.spec.i18nKey;
  }

  get logLevel(): LogLevel {
    return this.spec.logLevel;
  }

  /** Serializable shape for crossing worker / network boundaries. */
  toJSON(): SerializedAppError {
    return this.details === undefined
      ? { code: this.code }
      : { code: this.code, details: this.details };
  }
}

export interface SerializedAppError {
  readonly code: ErrorCode;
  readonly details?: ErrorDetails;
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Rebuilds an AppError from its serialized form (e.g. a Web Worker message). */
export function deserializeAppError(value: unknown): AppError {
  if (typeof value === 'object' && value !== null && 'code' in value) {
    const code: unknown = value.code;
    if (isErrorCode(code)) {
      const details: unknown = 'details' in value ? value.details : undefined;
      return new AppError(code, isErrorDetails(details) ? details : undefined);
    }
  }
  return new AppError('INTERNAL');
}

function isErrorDetails(value: unknown): value is ErrorDetails {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value).every(
    (entry) => typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean',
  );
}

/** Wraps any thrown value as an AppError (unknown errors become INTERNAL with the cause kept). */
export function toAppError(error: unknown, fallback: ErrorCode = 'INTERNAL'): AppError {
  if (error instanceof AppError) return error;
  return new AppError(fallback, undefined, { cause: error });
}

/** Best code for an HTTP error response that carries no readable problem document. */
export function errorCodeForStatus(status: number): ErrorCode {
  if (status === 429) return 'RATE_LIMITED';
  if (status === 503) return 'DEPENDENCY_UNAVAILABLE';
  if (status >= 500) return 'UPSTREAM_FAILED';
  return 'BAD_REQUEST';
}
