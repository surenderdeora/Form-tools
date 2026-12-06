import { z } from 'zod';
import { parseDayKey } from '../dates';
import { DEFAULT_LOCALE, LOCALES } from '../i18n/index';

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: 'use lowercase letters, digits and single hyphens',
  });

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

export function pickLocalized(text: LocalizedText, locale: (typeof LOCALES)[number]): string {
  return text[locale] ?? text[DEFAULT_LOCALE] ?? '';
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
