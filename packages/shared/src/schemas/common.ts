import { z } from 'zod';
import { parseDayKey } from '../dates';
import { DEFAULT_LOCALE, LOCALES } from '../i18n/index';
import { SLUG_LENGTH, SLUG_PATTERN } from '../routes';

export const slugSchema = z
  .string()
  .trim()
  .min(SLUG_LENGTH.min)
  .max(SLUG_LENGTH.max)
  .regex(SLUG_PATTERN, { error: 'use lowercase letters, digits and single hyphens' });

export const dayKeySchema = z
  .string()
  .refine((value) => parseDayKey(value) !== null, { error: 'must be a real date as YYYY-MM-DD' });

export const httpsUrlSchema = z.url({ protocol: /^https$/, error: 'must be an https:// URL' });

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, { error: 'must be a colour like #0f766e' })
  .transform((value) => value.toLowerCase());

/** Text in several locales; the default locale is required, others fall back to it. */
export const localizedTextSchema = z
  .partialRecord(z.enum(LOCALES), z.string().trim().max(5000))
  .refine((value) => (value[DEFAULT_LOCALE] ?? '').length > 0, {
    error: `the ${DEFAULT_LOCALE} text is required`,
  });
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/** A text as a page shows it: in its locale, or in the default locale it fell back to. */
export interface LocalizedPart {
  readonly text: string;
  /** The locale the text is in, so a page can mark a fallback with `lang` (WCAG 3.1.2). */
  readonly locale: (typeof LOCALES)[number];
}

/** The text in `locale`, or in the default locale when that one is missing or left empty. */
export function localizedPart(
  text: LocalizedText,
  locale: (typeof LOCALES)[number],
): LocalizedPart {
  const localized = text[locale];
  return localized === undefined || localized === ''
    ? { text: text[DEFAULT_LOCALE] ?? '', locale: DEFAULT_LOCALE }
    : { text: localized, locale };
}

/** The text in `locale`, or in the default locale when that one is missing or left empty. */
export function pickLocalized(text: LocalizedText, locale: (typeof LOCALES)[number]): string {
  return localizedPart(text, locale).text;
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
