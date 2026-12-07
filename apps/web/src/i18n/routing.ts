import { defineRouting } from 'next-intl/routing';
import { DEFAULT_LOCALE, LOCALES } from '@formtools/shared/i18n';

/**
 * ADR-0008: English unprefixed, Hindi under /hi. No locale detection, cookie or Link header:
 * visitors are never redirected by language (a dismissible suggestion is shown instead) and
 * hreflang comes from page metadata and the sitemap.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'as-needed',
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
});
