/** Helpers shared by every page and layout under `app/[locale]`. */
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { isLocale, type Locale } from '@formtools/shared/i18n';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import type { VisibilityContext } from '@formtools/shared/tools';
import { renderEnv } from './env';
import { getPublicSettings } from './settings';

/** The `[locale]` route param, narrowed (unknown values are a 404). */
export async function resolveLocale(params: Promise<{ readonly locale: string }>): Promise<Locale> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return locale;
}

export interface PageContext {
  readonly settings: PublicSettings;
  readonly siteUrl: string;
  readonly visibility: VisibilityContext;
}

/** Settings, site URL and tool visibility for this render (deduplicated per request). */
export const getPageContext = cache(async (): Promise<PageContext> => {
  const settings = await getPublicSettings();
  return {
    settings,
    siteUrl: renderEnv().SITE_URL,
    visibility: { hasPublishedPassportPresets: settings.hasPublishedPassportPresets },
  };
});
