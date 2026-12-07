/**
 * Locale registry. Adding a locale = one entry here + `messages/<code>.json` + content files;
 * routing, hreflang, sitemap and the language switcher all derive from this list.
 */

export const LOCALES = ['en', 'hi'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

export interface LocaleMeta {
  /** Name shown in the language switcher, written in the language itself. */
  readonly nativeName: string;
  /** `<html lang>` and hreflang value. */
  readonly htmlLang: string;
  /** Open Graph locale. */
  readonly ogLocale: string;
  /** BCP 47 tag for `Intl` formatting (dates and numbers as people in the region write them). */
  readonly intlLocale: string;
  readonly dir: 'ltr' | 'rtl';
}

export const LOCALE_META: Readonly<Record<Locale, LocaleMeta>> = {
  en: { nativeName: 'English', htmlLang: 'en', ogLocale: 'en_IN', intlLocale: 'en-IN', dir: 'ltr' },
  hi: { nativeName: 'हिन्दी', htmlLang: 'hi', ogLocale: 'hi_IN', intlLocale: 'hi-IN', dir: 'ltr' },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Picks the best supported locale from an Accept-Language header (for suggestions only). */
export function matchLocale(acceptLanguage: string | null | undefined): Locale | null {
  if (!acceptLanguage) return null;
  const ranked = acceptLanguage
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
      const weight = q === undefined ? 1 : Number(q.slice(2));
      return { tag: tag.toLowerCase(), weight: Number.isFinite(weight) ? weight : 0 };
    })
    .filter((entry) => entry.tag.length > 0 && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  for (const { tag } of ranked) {
    const base = tag.split('-')[0];
    if (isLocale(base)) return base;
  }
  return null;
}

/** A value for every locale (adding a locale extends every such record automatically). */
export function mapLocales<T>(valueOf: (locale: Locale) => T): Record<Locale, T> {
  const record: Partial<Record<Locale, T>> = {};
  for (const locale of LOCALES) record[locale] = valueOf(locale);
  // Complete by construction: LOCALES lists every Locale.
  return record as Record<Locale, T>;
}

/** Like `mapLocales`, for values that are computed asynchronously (all locales in parallel). */
export async function mapLocalesAsync<T>(
  valueOf: (locale: Locale) => Promise<T>,
): Promise<Record<Locale, T>> {
  const entries = await Promise.all(
    LOCALES.map(async (locale) => [locale, await valueOf(locale)] as const),
  );
  const record: Partial<Record<Locale, T>> = {};
  for (const [locale, value] of entries) record[locale] = value;
  // Complete by construction: LOCALES lists every Locale.
  return record as Record<Locale, T>;
}
