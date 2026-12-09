/**
 * Stand-in for `next-intl/server` in unit tests: a translator over the real message catalogs,
 * so tests also prove that every key the code asks for exists. Use with
 * `vi.mock('next-intl/server', () => import('@/test/intl'))`.
 */
import { createTranslator } from 'next-intl';
import type { Locale } from '@formtools/shared/i18n';
import { loadMessages } from '@formtools/shared/i18n/load';

export async function getTranslations({ locale }: { readonly locale: Locale }) {
  return createTranslator({ locale, messages: await loadMessages(locale) });
}

export async function getMessages({ locale }: { readonly locale: Locale }) {
  return loadMessages(locale);
}
