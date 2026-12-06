/**
 * Product-wide constants. Values that the owner may tune at runtime (limits, retention) are
 * defaults here and overridable from admin Settings; everything else is fixed by design.
 */

export const KIB = 1024;
export const MIB = 1024 * 1024;

/** Upload limits for in-browser tools (AGENTS.md §7; configurable in Settings). */
export const FILE_LIMIT_DEFAULTS = {
  imageMaxBytes: 30 * MIB,
  pdfMaxBytesDesktop: 100 * MIB,
  pdfMaxBytesMobile: 50 * MIB,
} as const;

/** Canvas safety limits: iOS Safari refuses canvases above ~16.7 megapixels. */
export const CANVAS_LIMITS = {
  maxPixels: 16_777_216,
  /** Inputs are downscaled before any work so that the longest side is at most this. */
  workingMaxSide: 4096,
} as const;

/** Target-size JPEG search parameters (AGENTS.md §7). */
export const TARGET_SEARCH = {
  minQuality: 0.05,
  maxQuality: 0.95,
  maxQualityIterations: 10,
  scaleStep: 0.9,
  maxScaleSteps: 40,
  minSide: 16,
} as const;

/** Analytics pipeline limits (AGENTS.md §11). */
export const ANALYTICS = {
  maxBatchEvents: 20,
  maxBatchBytes: 8 * KIB,
  pingIntervalMs: 30_000,
  sessionGapMs: 30 * 60_000,
  rawRetentionDaysDefault: 180,
  saltTtlSeconds: 48 * 60 * 60,
  liveWindowMs: 5 * 60_000,
  liveStreamIntervalMs: 3_000,
  liveKeepAliveMs: 15_000,
  ingestFlushMs: 2_000,
  ingestBatchSize: 500,
  streamMaxLength: 1_000_000,
  searchQueryMaxLength: 64,
  errorMessageMaxLength: 200,
  pathMaxLength: 512,
} as const;

export const ROLES = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

/** Admin authentication policy (AGENTS.md §12). */
export const AUTH = {
  sessionCookieName: '__Host-sid',
  csrfHeaderName: 'x-csrf-token',
  sessionIdleMs: 30 * 60_000,
  sessionAbsoluteMs: 12 * 60 * 60_000,
  passwordMinLength: 12,
  passwordMaxLength: 256,
  recoveryCodeCount: 10,
  mfaPendingTtlMs: 5 * 60_000,
  totp: { digits: 6, periodSeconds: 30, window: 1 },
  lockout: { freeAttempts: 5, baseDelayMs: 60_000, maxDelayMs: 60 * 60_000 },
} as const;

/** Outcomes recorded in the admin login history. */
export const LOGIN_OUTCOMES = [
  'success',
  'bad_credentials',
  'bad_second_factor',
  'locked',
  'disabled',
  'rate_limited',
] as const;
export type LoginOutcome = (typeof LOGIN_OUTCOMES)[number];

/** Redirect status codes the admin can choose (permanent only, AGENTS.md §8). */
export const REDIRECT_STATUS_CODES = [301, 308] as const;
export type RedirectStatusCode = (typeof REDIRECT_STATUS_CODES)[number];

/** API request size limits (AGENTS.md §13). */
export const BODY_LIMITS = {
  json: 100 * KIB,
  events: ANALYTICS.maxBatchBytes,
  media: 2 * MIB,
} as const;

export const MEDIA = {
  maxBytes: 2 * MIB,
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  urlPrefix: '/media/',
} as const;
export type MediaMimeType = (typeof MEDIA.allowedMimeTypes)[number];

/** What an uploaded media file is used for (admin Branding). */
export const MEDIA_PURPOSES = ['logo-light', 'logo-dark', 'favicon', 'og-image'] as const;
export type MediaPurpose = (typeof MEDIA_PURPOSES)[number];

/** Report day boundaries use this time zone unless changed in Settings. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** Neutral brand shown until the owner sets a name in admin Branding (AGENTS.md §1). */
export const PLACEHOLDER_SITE_NAME = 'Site Name';

/** Exam/passport content is flagged for review after this many days. */
export const CONTENT_FRESHNESS_DAYS = 90;

export const HEADER_NAMES = {
  requestId: 'x-request-id',
  cfConnectingIp: 'cf-connecting-ip',
  cfCountry: 'cf-ipcountry',
  cfRegion: 'cf-region',
  cfCity: 'cf-ipcity',
  revalidateSignature: 'x-revalidate-signature',
  revalidateTimestamp: 'x-revalidate-timestamp',
  nonce: 'x-nonce',
  gpc: 'sec-gpc',
} as const;

/** Countries where persistent analytics identifiers are never used (EEA + UK + Switzerland). */
export const CONSENT_REQUIRED_COUNTRIES: ReadonlySet<string> = new Set([
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'IS',
  'LI',
  'NO',
  'GB',
  'CH',
]);
