/**
 * Page content shapes (AGENTS.md §8). Default copy lives in content files in apps/web; editors can
 * override title, description, intro and FAQs per tool and locale from the admin.
 */
import { z } from 'zod';
import { graphemeLength, SEO_LIMITS } from '../seo';
import { dayKeySchema, httpsUrlSchema, slugSchema } from './common';

/**
 * Trimmed text whose length is measured in user-perceived characters, so Hindi copy is not
 * penalised for combining vowel signs. The raw cap only bounds the work done per value.
 */
function measuredText(min: number, max: number) {
  return z
    .string()
    .trim()
    .max(max * 8)
    .refine(
      (value) => {
        const length = graphemeLength(value);
        return length >= min && length <= max;
      },
      { error: `Use ${String(min)}–${String(max)} characters.` },
    );
}

export const faqSchema = z.object({
  question: z.string().trim().min(5).max(200),
  answer: z.string().trim().min(10).max(1500),
});
export type Faq = z.infer<typeof faqSchema>;

/** An official page a statement relies on, with the day someone last checked it (AGENTS.md §0.5). */
export const sourceLinkSchema = z.object({
  label: z.string().trim().min(2).max(160),
  url: httpsUrlSchema,
  verifiedOn: dayKeySchema,
});

const titleSchema = measuredText(SEO_LIMITS.titleMin, SEO_LIMITS.titleMax);
const descriptionSchema = measuredText(SEO_LIMITS.descriptionMin, SEO_LIMITS.descriptionMax);
const h1Schema = measuredText(5, 90);

/** Full content of a tool or preset page in one locale. */
export const toolPageContentSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  h1: h1Schema,
  /** One-sentence answer shown directly under the H1. */
  answer: measuredText(20, 320),
  /** Optional extra paragraph (used by preset pages to explain the specific target). */
  intro: z.string().trim().max(1200).optional(),
  howTo: z.array(z.string().trim().min(5).max(300)).min(3).max(5),
  whyFail: z
    .array(
      z.object({
        problem: z.string().trim().min(5).max(200),
        fix: z.string().trim().min(10).max(500),
      }),
    )
    .min(3)
    .max(8),
  faqs: z.array(faqSchema).min(5).max(8),
  sources: z.array(sourceLinkSchema).max(8).default([]),
});
export type ToolPageContent = z.infer<typeof toolPageContentSchema>;

/** Fields an editor can override from the admin (others always come from the content file). */
export const toolContentOverrideSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    intro: z.string().trim().min(20).max(1200),
    faqs: z.array(faqSchema).min(5).max(8),
  })
  .partial();
export type ToolContentOverride = z.infer<typeof toolContentOverrideSchema>;

export const publicContentOverridesSchema = z.object({
  overrides: z.array(
    z.object({
      slug: slugSchema,
      locale: z.string(),
      override: toolContentOverrideSchema,
      updatedAt: z.string(),
    }),
  ),
});

/** Publication workflow for guides; only PUBLISHED guides are public. */
export const GUIDE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type GuideStatus = (typeof GUIDE_STATUSES)[number];

export type SourceLink = z.infer<typeof sourceLinkSchema>;

/** An evergreen guide in one locale (Markdown body, sanitized on render). */
export const guideSchema = z.object({
  slug: slugSchema,
  title: titleSchema,
  description: descriptionSchema,
  h1: h1Schema,
  bodyMarkdown: z.string().trim().min(200).max(60_000),
  lastReviewed: dayKeySchema,
  sources: z.array(sourceLinkSchema).max(12).default([]),
});
export type Guide = z.infer<typeof guideSchema>;
