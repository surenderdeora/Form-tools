/**
 * Exam / passport / visa presets (AGENTS.md §5, §12). Workflow:
 * DRAFT → VERIFIED (official source URL, date, verifier) → PUBLISHED → ARCHIVED.
 * Only PUBLISHED presets are public, routable and indexable. Specs are never invented: every
 * published preset cites the official notification or government page it came from.
 */
import { z } from 'zod';
import { IMAGE_OUTPUT_LIMITS } from '../constants';
import { dayKeySchema, httpsUrlSchema, localizedTextSchema, slugSchema } from './common';

export const PRESET_STATUSES = ['DRAFT', 'VERIFIED', 'PUBLISHED', 'ARCHIVED'] as const;
export type PresetStatus = (typeof PRESET_STATUSES)[number];

/** Allowed workflow transitions. */
export const PRESET_TRANSITIONS: Readonly<Record<PresetStatus, readonly PresetStatus[]>> = {
  DRAFT: ['VERIFIED', 'ARCHIVED'],
  VERIFIED: ['PUBLISHED', 'DRAFT', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED', 'DRAFT'],
  ARCHIVED: ['DRAFT'],
};

export function canTransition(from: PresetStatus, to: PresetStatus): boolean {
  return PRESET_TRANSITIONS[from].includes(to);
}

export const PRESET_KINDS = ['exam', 'passport', 'visa'] as const;
export type PresetKind = (typeof PRESET_KINDS)[number];

export const SPEC_KINDS = [
  'photo',
  'signature',
  'thumb-impression',
  'handwritten-declaration',
  'document',
] as const;
export type SpecKind = (typeof SPEC_KINDS)[number];

export const presetSpecSchema = z
  .object({
    kind: z.enum(SPEC_KINDS),
    formats: z.array(z.enum(['jpeg', 'png', 'pdf'])).min(1),
    minKb: z.number().positive().max(100_000).nullable(),
    maxKb: z.number().positive().max(100_000).nullable(),
    widthPx: z.number().int().positive().max(IMAGE_OUTPUT_LIMITS.maxSide).nullable(),
    heightPx: z.number().int().positive().max(IMAGE_OUTPUT_LIMITS.maxSide).nullable(),
    widthMm: z.number().positive().max(500).nullable(),
    heightMm: z.number().positive().max(500).nullable(),
    dpi: z
      .number()
      .int()
      .min(IMAGE_OUTPUT_LIMITS.minDpi)
      .max(IMAGE_OUTPUT_LIMITS.maxDpi)
      .nullable(),
    background: z.enum(['white', 'light', 'plain', 'any']).nullable(),
    notes: localizedTextSchema.nullable(),
  })
  .refine((spec) => spec.minKb === null || spec.maxKb === null || spec.minKb <= spec.maxKb, {
    error: 'minimum size must not exceed maximum size',
    path: ['minKb'],
  });
export type PresetSpec = z.infer<typeof presetSpecSchema>;

export const presetFaqSchema = z.object({
  question: localizedTextSchema,
  answer: localizedTextSchema,
});

export const presetBaseSchema = z.object({
  slug: slugSchema,
  kind: z.enum(PRESET_KINDS),
  /** ISO 3166-1 alpha-2 for passport/visa presets. */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
  name: localizedTextSchema,
  conductingBody: localizedTextSchema,
  specs: z.array(presetSpecSchema).min(1).max(10),
  rejectionReasons: z.array(localizedTextSchema).max(12),
  faqs: z.array(presetFaqSchema).max(8),
  sourceUrl: httpsUrlSchema.nullable(),
  sourceTitle: z.string().trim().max(200).nullable(),
  verifiedOn: dayKeySchema.nullable(),
  verifiedBy: z.string().trim().max(120).nullable(),
});
export type PresetInput = z.infer<typeof presetBaseSchema>;

/** A preset may become VERIFIED/PUBLISHED only with an official source, date and verifier. */
export function missingVerificationFields(preset: PresetInput): string[] {
  const missing: string[] = [];
  if (preset.sourceUrl === null) missing.push('sourceUrl');
  if (preset.sourceTitle === null || preset.sourceTitle === '') missing.push('sourceTitle');
  if (preset.verifiedOn === null) missing.push('verifiedOn');
  if (preset.verifiedBy === null || preset.verifiedBy === '') missing.push('verifiedBy');
  return missing;
}

/** Shape served publicly (PUBLISHED only; the verifier's name is not exposed). */
export const publicPresetSchema = presetBaseSchema.omit({ verifiedBy: true }).extend({
  sourceUrl: httpsUrlSchema,
  sourceTitle: z.string(),
  verifiedOn: dayKeySchema,
  /** When the preset last changed (an ISO 8601 instant): the lastmod of its page in the sitemap. */
  updatedAt: z.iso.datetime(),
});
export type PublicPreset = z.infer<typeof publicPresetSchema>;

export const publicPresetsResponseSchema = z.object({ presets: z.array(publicPresetSchema) });
