import { locale as rootLocale } from 'next/root-params';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale } from '@formtools/shared/i18n';
import { loadMessages } from '@formtools/shared/i18n/load';

/**
 * Locale for server rendering: an explicit `locale` (route handlers pass one) or the `[locale]`
 * root segment via next/root-params, which keeps pages static (ADR-0032).
 */
export default getRequestConfig(async ({ locale: explicit }) => {
  const requested = explicit ?? (await rootLocale());
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;
  // Dates on public pages are calendar dates (YYYY-MM-DD), so they are formatted in UTC.
  return { locale, messages: await loadMessages(locale), timeZone: 'UTC' };
});
