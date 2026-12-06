/**
 * First-party analytics events (AGENTS.md §11). The browser tracker sends these shapes to
 * `POST /e`; the API validates them with these schemas. Events never carry file names, file
 * contents or personal data: sizes are bucketed and free text is sanitized and truncated.
 */
import { z } from 'zod';
import { ANALYTICS } from './constants';
import { ERROR_CODE_LIST } from './errors';
import { LOCALES } from './i18n/index';

export const EVENT_NAMES = [
  'pageview',
  'engagement',
  'scroll',
  'tool_open',
  'file_added',
  'process_success',
  'process_error',
  'download',
  'outbound',
  'search',
  'vitals',
  'js_error',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export const FILE_KINDS = [
  'jpeg',
  'png',
  'webp',
  'heic',
  'gif',
  'bmp',
  'tiff',
  'pdf',
  'other',
] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const VITAL_METRICS = ['LCP', 'INP', 'CLS', 'TTFB', 'FCP'] as const;
export type VitalMetric = (typeof VITAL_METRICS)[number];

export const SCROLL_DEPTHS = [25, 50, 75, 100] as const;

const pathSchema = z
  .string()
  .min(1)
  .max(ANALYTICS.pathMaxLength)
  .regex(/^\/[^\s?#]*$/, { error: 'path must start with / and contain no query or fragment' });
const slugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const sizeBucketSchema = z.string().regex(/^(<\d{1,6}KB|>=30MB)$/);
const utmSchema = z.string().trim().max(100).optional();
const durationMsSchema = z
  .number()
  .int()
  .min(0)
  .max(24 * 60 * 60 * 1000);

const common = {
  /** Client clock (ms since epoch); the server stores its own receive time. */
  ts: z.number().int().min(0),
  path: pathSchema,
};

export const pageviewEventSchema = z.object({
  name: z.literal('pageview'),
  ...common,
  locale: z.enum(LOCALES),
  referrer: z.string().max(2048).optional(),
  utmSource: utmSchema,
  utmMedium: utmSchema,
  utmCampaign: utmSchema,
  screenWidth: z.number().int().min(0).max(20_000).optional(),
  screenHeight: z.number().int().min(0).max(20_000).optional(),
  language: z.string().max(35).optional(),
  notFound: z.boolean().optional(),
});

export const engagementEventSchema = z.object({
  name: z.literal('engagement'),
  ...common,
  ms: durationMsSchema,
});

export const scrollEventSchema = z.object({
  name: z.literal('scroll'),
  ...common,
  depth: z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]),
});

export const toolOpenEventSchema = z.object({
  name: z.literal('tool_open'),
  ...common,
  tool: slugSchema,
  preset: slugSchema.optional(),
});

export const fileAddedEventSchema = z.object({
  name: z.literal('file_added'),
  ...common,
  tool: slugSchema,
  fileKind: z.enum(FILE_KINDS),
  sizeBucket: sizeBucketSchema,
});

export const processSuccessEventSchema = z.object({
  name: z.literal('process_success'),
  ...common,
  tool: slugSchema,
  preset: slugSchema.optional(),
  ms: durationMsSchema,
  inSizeBucket: sizeBucketSchema,
  outSizeBucket: sizeBucketSchema,
});

export const processErrorEventSchema = z.object({
  name: z.literal('process_error'),
  ...common,
  tool: slugSchema,
  code: z.enum(ERROR_CODE_LIST),
});

export const downloadEventSchema = z.object({
  name: z.literal('download'),
  ...common,
  tool: slugSchema,
  preset: slugSchema.optional(),
});

export const outboundEventSchema = z.object({
  name: z.literal('outbound'),
  ...common,
  /** Destination host only. */
  host: z
    .string()
    .min(1)
    .max(253)
    .regex(/^[a-z0-9.-]+$/i),
});

export const searchEventSchema = z.object({
  name: z.literal('search'),
  ...common,
  query: z.string().max(ANALYTICS.searchQueryMaxLength),
  results: z.number().int().min(0).max(10_000),
});

export const vitalsEventSchema = z.object({
  name: z.literal('vitals'),
  ...common,
  metric: z.enum(VITAL_METRICS),
  value: z.number().min(0).max(600_000),
  rating: z.enum(['good', 'needs-improvement', 'poor']),
});

export const jsErrorEventSchema = z.object({
  name: z.literal('js_error'),
  ...common,
  message: z.string().max(ANALYTICS.errorMessageMaxLength),
  fingerprint: z.string().regex(/^[a-f0-9]{8,64}$/),
});

export const analyticsEventSchema = z.discriminatedUnion('name', [
  pageviewEventSchema,
  engagementEventSchema,
  scrollEventSchema,
  toolOpenEventSchema,
  fileAddedEventSchema,
  processSuccessEventSchema,
  processErrorEventSchema,
  downloadEventSchema,
  outboundEventSchema,
  searchEventSchema,
  vitalsEventSchema,
  jsErrorEventSchema,
]);
export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;

/** Optional persistent anonymous id (only when enabled in Settings and allowed for the visitor). */
const anonymousIdSchema = z.uuid();

export const eventBatchSchema = z.object({
  v: z.literal(1),
  events: z.array(analyticsEventSchema).min(1).max(ANALYTICS.maxBatchEvents),
  aid: anonymousIdSchema.optional(),
});
export type EventBatch = z.infer<typeof eventBatchSchema>;

export const pingSchema = z.object({
  v: z.literal(1),
  path: pathSchema,
  aid: anonymousIdSchema.optional(),
});
export type Ping = z.infer<typeof pingSchema>;

/** Response of `POST /e/ping`: tells the tracker whether a persistent id may be stored. */
export const pingResponseSchema = z.object({
  persistentId: z.boolean(),
});
export type PingResponse = z.infer<typeof pingResponseSchema>;

const EMAIL_PATTERN = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const LONG_NUMBER_PATTERN = /\d[\d\s-]{5,}\d/g;
const URL_PATTERN = /\bhttps?:\/\/\S+/gi;

/**
 * Removes things that could identify a person from free text (search queries, error messages)
 * before it is sent or stored: e-mail addresses, long digit runs (phone, roll or Aadhaar-like
 * numbers) and URLs; then collapses whitespace and truncates.
 */
export function sanitizeFreeText(value: string, maxLength: number): string {
  return value
    .replace(URL_PATTERN, '[url]')
    .replace(EMAIL_PATTERN, '[email]')
    .replace(LONG_NUMBER_PATTERN, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeSearchQuery(query: string): string {
  return sanitizeFreeText(query.toLowerCase(), ANALYTICS.searchQueryMaxLength);
}

export function sanitizeErrorMessage(message: string): string {
  return sanitizeFreeText(message, ANALYTICS.errorMessageMaxLength);
}
