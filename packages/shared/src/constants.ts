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

/**
 * What image tools may ask for (AGENTS.md §7): the largest output side (also the largest a
 * preset may state) and the DPI range offered in settings and preset specs.
 */
export const IMAGE_OUTPUT_LIMITS = {
  maxSide: 10_000,
  minDpi: 50,
  maxDpi: 1200,
} as const;

/** Most files one tool page queues at a time (batch tools, merge and JPG to PDF). */
export const TOOL_QUEUE_MAX_FILES = 50;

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
  /**
   * Lowest JPEG or WebP quality used while the picture may still get smaller (ADR-0070). Below
   * it, colours shift and edges break into blocks, so fewer pixels look better than more.
   */
  shrinkFloorQuality: 0.6,
  maxQualityIterations: 10,
  scaleStep: 0.9,
  maxScaleSteps: 40,
  minSide: 16,
} as const;

/** Exam, passport and visa presets in the tools and on their pages (ADR-0071). */
export const PRESET_CHOICES = {
  /**
   * DPI that turns a spec's size in mm into pixels when the spec states neither pixels nor a
   * DPI: the usual print resolution, shown in the DPI field and recorded in the file.
   */
  dpiFallback: 300,
  /** Most published presets the public settings list (the proxy turns other slugs into 404s). */
  maxPublished: 2000,
} as const;

/** PDF tools (AGENTS.md §5, §7). */
export const PDF_LIMITS = {
  /** Most files one merge or one JPG to PDF combines; together they must also fit the PDF size limit. */
  maxFiles: TOOL_QUEUE_MAX_FILES,
  /** Longest page-range text accepted ("1-3, 5, 8-10"). */
  maxRangeText: 200,
  /** Resolutions pages are drawn at (PDF to JPG, and compressing by turning pages into images). */
  minRenderDpi: 36,
  maxRenderDpi: 600,
  /** Widest margin JPG to PDF puts around each image, in millimetres. */
  maxMarginMm: 50,
  /** Largest page side PDF readers support: 200 inches (ISO 32000-1, Annex C). */
  maxPagePoints: 14_400,
  /**
   * Resolutions an image may state that JPG to PDF uses for its printed size. Others (such as
   * 1 dpi) are mistakes, and such images are placed at one point per pixel.
   */
  minStatedDpi: 36,
  maxStatedDpi: 2400,
} as const;

/** What the signature tool accepts (AGENTS.md §7). */
export const SIGNATURE_LIMITS = {
  /** Highest grey level that may count as ink; at 255 the white paper would be ink too. */
  maxThreshold: 254,
  /** Most paper around the ink, in output pixels. */
  maxPaddingPx: 200,
} as const;

/** The name and date strip under a photo (AGENTS.md §7). */
export const NAME_DATE_STRIP = {
  /** Share of the output height the strip takes. */
  minRatio: 0.1,
  maxRatio: 0.4,
  /** Longest name accepted, in Unicode code points; the text is fitted to the strip anyway. */
  maxNameLength: 80,
  /** Smallest text the strip uses; a name that would need smaller text is refused. */
  minFontPx: 8,
} as const;

/** Dates the age calculator accepts, as `YYYY-MM-DD` (AGENTS.md §5, §7). */
export const AGE_CALCULATOR = {
  minDay: '1900-01-01',
  maxDay: '2100-12-31',
} as const;

/** CGPA to percentage (AGENTS.md §5): percentage = multiplier × CGPA + offset. */
export const CGPA_LIMITS = {
  /** Highest CGPA accepted: 10-point scales are the largest in common use. */
  maxCgpa: 10,
  /** Most decimal places in a CGPA and in the numbers of a custom formula. */
  maxDecimals: 4,
  /** Largest multiplier and largest offset (either sign) a custom formula may use. */
  maxMultiplier: 100,
  maxOffset: 100,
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

/**
 * Contact messages, privacy requests included, are deleted this many months after they arrive
 * (stated in the privacy policy; deleted by a scheduled worker job).
 */
export const CONTACT_RETENTION_MONTHS = 12;

/**
 * Official pages the privacy and cookie policies link to, including the opt-outs that AdSense
 * requires a publisher's privacy policy to mention. Verified on 2026-12-07; check them again
 * whenever the policies are reviewed.
 */
export const POLICY_LINKS = {
  googlePartnerSites: 'https://policies.google.com/technologies/partner-sites',
  googleAdsSettings: 'https://adssettings.google.com',
  aboutAdsOptOut: 'https://optout.aboutads.info/',
  cloudflarePrivacy: 'https://www.cloudflare.com/privacypolicy/',
  cloudflareCookies:
    'https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/',
  turnstilePrivacy: 'https://www.cloudflare.com/turnstile-privacy-policy/',
} as const;
export type PolicyLink = keyof typeof POLICY_LINKS;

/**
 * Cloudflare Turnstile, verified against developers.cloudflare.com/turnstile on 2026-12-07. The
 * browser loads the script from this exact URL (Cloudflare: proxying or caching it breaks the
 * widget); explicit rendering shows the widget only when the contact form mounts.
 */
export const TURNSTILE = {
  origin: 'https://challenges.cloudflare.com',
  scriptUrl: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  siteverifyUrl: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
} as const;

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
