/**
 * Site settings (AGENTS.md §1, §12). Stored per key in the `settings` table, validated with these
 * schemas. Nothing about the brand is hardcoded: before setup the neutral placeholder is used.
 */
import { z } from 'zod';
import { adsSettingsSchema } from '../ads';
import {
  ANALYTICS,
  DEFAULT_TIME_ZONE,
  FILE_LIMIT_DEFAULTS,
  MIB,
  PLACEHOLDER_SITE_NAME,
  PRESET_CHOICES,
} from '../constants';
import { isValidTimeZone } from '../dates';
import { featureFlagOverridesSchema } from '../feature-flags';
import { ALL_CRAWLER_AGENTS, type CrawlerAgent } from '../seo';
import { DEFAULT_SOURCE_RULES, sourceRulesSchema } from '../sources';
import { hexColorSchema, httpsUrlSchema, slugSchema } from './common';
import { PRESET_KINDS } from './presets';

/** Default accent until the owner picks one (validated for contrast in the UI). */
export const DEFAULT_BRAND_COLOR = '#0f766e';

const mediaUrlSchema = z.string().regex(/^\/media\/[a-f0-9]{16,64}\.(png|jpe?g|webp)$/, {
  error: 'must be an uploaded media file',
});

export const SOCIAL_NETWORKS = [
  'x',
  'facebook',
  'instagram',
  'youtube',
  'linkedin',
  'telegram',
  'whatsapp',
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export const brandingSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(40).default(PLACEHOLDER_SITE_NAME),
  tagline: z.string().trim().max(120).default(''),
  logoLight: mediaUrlSchema.nullable().default(null),
  logoDark: mediaUrlSchema.nullable().default(null),
  favicon: mediaUrlSchema.nullable().default(null),
  ogImage: mediaUrlSchema.nullable().default(null),
  brandColor: hexColorSchema.default(DEFAULT_BRAND_COLOR),
  socialLinks: z.partialRecord(z.enum(SOCIAL_NETWORKS), httpsUrlSchema).default({}),
  footerText: z.string().trim().max(300).default(''),
  contactEmail: z.email().nullable().default(null),
});
export type BrandingSettings = z.infer<typeof brandingSettingsSchema>;

/** Facts used to fill the legal page templates (flagged for professional review in HANDOFF). */
export const legalSettingsSchema = z.object({
  operatorName: z.string().trim().max(120).default(''),
  operatorType: z.enum(['individual', 'business']).default('individual'),
  country: z.string().trim().max(80).default('India'),
  city: z.string().trim().max(80).default(''),
  grievanceOfficerName: z.string().trim().max(120).default(''),
  grievanceOfficerEmail: z.email().nullable().default(null),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
});
export type LegalSettings = z.infer<typeof legalSettingsSchema>;

export const adsSettingsWithTxtSchema = adsSettingsSchema.extend({
  /** Extra ads.txt lines added after the generated Google line. */
  adsTxtExtra: z.string().max(10_000).default(''),
});
export type AdsSettingsWithTxt = z.infer<typeof adsSettingsWithTxtSchema>;

export const ANALYTICS_MODES = ['cookieless', 'anonymous-id'] as const;
export type AnalyticsMode = (typeof ANALYTICS_MODES)[number];

export const analyticsSettingsSchema = z.object({
  mode: z.enum(ANALYTICS_MODES).default('cookieless'),
  rawRetentionDays: z.number().int().min(30).max(730).default(ANALYTICS.rawRetentionDaysDefault),
  sourceRules: sourceRulesSchema.default(() => [...DEFAULT_SOURCE_RULES]),
});
export type AnalyticsSettings = z.infer<typeof analyticsSettingsSchema>;

const verificationTokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,128}$/, { error: 'paste only the content value of the meta tag' })
  .nullable()
  .default(null);

const crawlerAgentSchema = z.custom<CrawlerAgent>(
  (value) => typeof value === 'string' && (ALL_CRAWLER_AGENTS as readonly string[]).includes(value),
);

export const seoSettingsSchema = z.object({
  blockedCrawlers: z.array(crawlerAgentSchema).default([]),
  googleVerification: verificationTokenSchema,
  bingVerification: verificationTokenSchema,
  yandexVerification: verificationTokenSchema,
  indexNowKey: z
    .string()
    .regex(/^[a-zA-Z0-9-]{8,128}$/, { error: '8-128 letters, digits or hyphens' })
    .nullable()
    .default(null),
});
export type SeoSettings = z.infer<typeof seoSettingsSchema>;

export const generalSettingsSchema = z.object({
  timeZone: z
    .string()
    .refine(isValidTimeZone, { error: 'unknown time zone' })
    .default(DEFAULT_TIME_ZONE),
  maintenance: z
    .object({
      enabled: z.boolean().default(false),
      retryAfterSeconds: z.number().int().min(60).max(86_400).default(1800),
    })
    .default({ enabled: false, retryAfterSeconds: 1800 }),
  features: featureFlagOverridesSchema.default({}),
});
export type GeneralSettings = z.infer<typeof generalSettingsSchema>;

export const limitsSettingsSchema = z.object({
  imageMaxBytes: z
    .number()
    .int()
    .min(MIB)
    .max(100 * MIB)
    .default(FILE_LIMIT_DEFAULTS.imageMaxBytes),
  pdfMaxBytesDesktop: z
    .number()
    .int()
    .min(MIB)
    .max(300 * MIB)
    .default(FILE_LIMIT_DEFAULTS.pdfMaxBytesDesktop),
  pdfMaxBytesMobile: z
    .number()
    .int()
    .min(MIB)
    .max(200 * MIB)
    .default(FILE_LIMIT_DEFAULTS.pdfMaxBytesMobile),
});
export type LimitsSettings = z.infer<typeof limitsSettingsSchema>;

/**
 * Non-secret parts of optional integrations. Every credential (Turnstile secret key, tokens,
 * passwords) lives AES-256-GCM-encrypted in `integration_secrets` under INTEGRATION_SECRET_NAMES.
 */
export const integrationsSettingsSchema = z.object({
  turnstile: z
    .object({
      /** Public site key from the Cloudflare Turnstile dashboard. */
      siteKey: z
        .string()
        .trim()
        .regex(/^[0-9A-Za-z_-]{10,100}$/, {
          error: 'paste the site key from the Cloudflare Turnstile dashboard',
        })
        .nullable()
        .default(null),
    })
    .default({ siteKey: null }),
});
export type IntegrationsSettings = z.infer<typeof integrationsSettingsSchema>;

/** Names of encrypted credentials in `integration_secrets`; never returned by any endpoint. */
export const INTEGRATION_SECRET_NAMES = {
  turnstileSecretKey: 'turnstile.secret-key',
} as const;
export type IntegrationSecretName =
  (typeof INTEGRATION_SECRET_NAMES)[keyof typeof INTEGRATION_SECRET_NAMES];

/** Settings keys stored in the database, each with its schema. */
export const SETTINGS_SCHEMAS = {
  branding: brandingSettingsSchema,
  legal: legalSettingsSchema,
  ads: adsSettingsWithTxtSchema,
  analytics: analyticsSettingsSchema,
  seo: seoSettingsSchema,
  general: generalSettingsSchema,
  limits: limitsSettingsSchema,
  integrations: integrationsSettingsSchema,
} as const;
export type SettingsKey = keyof typeof SETTINGS_SCHEMAS;
export const SETTINGS_KEYS = Object.keys(SETTINGS_SCHEMAS) as [SettingsKey, ...SettingsKey[]];

export type SettingsValue<K extends SettingsKey> = z.output<(typeof SETTINGS_SCHEMAS)[K]>;

/**
 * Safe subset served by `GET /v1/public/settings` and baked into static pages. Never contains
 * secrets or integration credentials (those live in the encrypted `integration_secrets` table).
 */
export const publicSettingsSchema = z.object({
  branding: brandingSettingsSchema,
  legal: legalSettingsSchema,
  ads: adsSettingsWithTxtSchema,
  analyticsMode: z.enum(ANALYTICS_MODES),
  /** How long detailed analytics events are kept (stated in the privacy policy). */
  analyticsRetentionDays: analyticsSettingsSchema.shape.rawRetentionDays,
  seo: seoSettingsSchema,
  maintenance: generalSettingsSchema.shape.maintenance,
  features: featureFlagOverridesSchema,
  limits: limitsSettingsSchema,
  turnstileSiteKey: z.string().nullable(),
  /** Every PUBLISHED preset: the proxy routes only these slugs to their pages (ADR-0071). */
  publishedPresets: z
    .array(z.object({ kind: z.enum(PRESET_KINDS), slug: slugSchema }))
    .max(PRESET_CHOICES.maxPublished),
  updatedAt: z.string(),
});
export type PublicSettings = z.infer<typeof publicSettingsSchema>;

/** Settings used before the database has any rows (and at build time, before warmup). */
export function defaultPublicSettings(): PublicSettings {
  return {
    branding: brandingSettingsSchema.parse({}),
    legal: legalSettingsSchema.parse({}),
    ads: adsSettingsWithTxtSchema.parse({}),
    analyticsMode: 'cookieless',
    analyticsRetentionDays: ANALYTICS.rawRetentionDaysDefault,
    seo: seoSettingsSchema.parse({}),
    maintenance: { enabled: false, retryAfterSeconds: 1800 },
    features: {},
    limits: limitsSettingsSchema.parse({}),
    turnstileSiteKey: null,
    publishedPresets: [],
    updatedAt: new Date(0).toISOString(),
  };
}
