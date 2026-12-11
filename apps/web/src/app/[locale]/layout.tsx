import type { Metadata, Viewport } from 'next';
import { getTranslations } from 'next-intl/server';
import { resolveFeatureFlags } from '@formtools/shared/feature-flags';
import { LOCALE_META, LOCALES, mapLocalesAsync } from '@formtools/shared/i18n';
import { SITE_FILES } from '@formtools/shared/routes';
import { brandStyleVariables, deriveBrandPalette, SURFACES } from '@formtools/ui/brand';
import { CommandPaletteHost } from '@/components/command-palette-host';
import { InlineScript } from '@/components/inline-script';
import { LanguageSuggestion } from '@/components/language-suggestion';
import { NetworkStatus } from '@/components/network-status';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Toaster } from '@/components/toaster';
import { hubLinks, rankTools, searchEntriesFor, toolLinks } from '@/lib/catalog';
import { siteMetadata } from '@/lib/metadata';
import { getPageContext, resolveLocale } from '@/lib/page';
import { PALETTE_RESULT_LIMIT } from '@/lib/search';
import { THEME_SCRIPT } from '@/lib/theme';
import { FONT_VARIABLES } from '../fonts';
import '../globals.css';

/*
 * Every locale is generated at build time. `dynamicParams` is set on each page, not here: Next.js
 * 16.5 renders a route's unknown params on demand only when none of its segments forbids it, and
 * preset pages render on their first visit (ADR-0071). Every other page forbids it, so any other
 * first segment is still a 404 (app-config.test.ts checks them all).
 */

/**
 * Pages regenerate at least hourly even when the build ran without the API (ISR safety net
 * behind warmup and on-demand revalidation). Must be a literal; equals DATA_REVALIDATE_SECONDS
 * in lib/api.ts (checked by app-config.test.ts).
 */
export const revalidate = 3600;

export function generateStaticParams(): { locale: string }[] {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { siteUrl, settings } = await getPageContext();
  return siteMetadata(siteUrl, settings);
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: SURFACES.light },
    { media: '(prefers-color-scheme: dark)', color: SURFACES.dark },
  ],
};

const FOOTER_TOOL_COUNT = 6;

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const locale = await resolveLocale(params);
  const [{ settings, visibility }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  const flags = resolveFeatureFlags(settings.features);
  const [hubs, popularTools, searchEntries, suggestionCopy] = await Promise.all([
    hubLinks(locale, visibility),
    toolLinks(locale, rankTools(visibility).slice(0, FOOTER_TOOL_COUNT)),
    flags.commandPalette ? searchEntriesFor(locale, visibility) : Promise.resolve([]),
    mapLocalesAsync(async (target) => {
      const tt = await getTranslations({ locale: target });
      const language = LOCALE_META[target].nativeName;
      return {
        text: tt('language.suggestion', { language }),
        action: tt('language.suggestionAction', { language }),
        dismiss: tt('language.dismiss'),
      };
    }),
  ]);
  const meta = LOCALE_META[locale];
  const paletteLabels = {
    title: t('palette.title'),
    close: t('common.close'),
    inputLabel: t('palette.inputLabel'),
    placeholder: t('palette.placeholder'),
    popular: t('palette.popular'),
    results: t('palette.results'),
    // Keeps the {query} placeholder for the palette to fill in.
    noResults: t('palette.noResults', { query: '{query}' }),
    kindTool: t('palette.kindTool'),
    kindPreset: t('palette.kindPreset'),
    hint: t('palette.hint'),
    resultCounts: Array.from({ length: PALETTE_RESULT_LIMIT + 1 }, (_, count) =>
      t('palette.resultCount', { count }),
    ),
  };

  return (
    <html
      lang={meta.htmlLang}
      dir={meta.dir}
      className={FONT_VARIABLES}
      style={brandStyleVariables(deriveBrandPalette(settings.branding.brandColor))}
      suppressHydrationWarning
    >
      <head>
        <InlineScript code={THEME_SCRIPT} />
        <link
          rel="search"
          type="application/opensearchdescription+xml"
          title={settings.branding.siteName}
          href={SITE_FILES.openSearch}
        />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="skip-link">
          {t('common.skipToContent')}
        </a>
        <SiteHeader locale={locale} settings={settings} hubs={hubs} />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter locale={locale} settings={settings} hubs={hubs} popularTools={popularTools} />
        <Toaster />
        <NetworkStatus offline={t('network.offline')} backOnline={t('network.backOnline')} />
        {flags.commandPalette ? (
          <CommandPaletteHost entries={searchEntries} labels={paletteLabels} />
        ) : null}
        {flags.languageSuggestion ? (
          <LanguageSuggestion locale={locale} copy={suggestionCopy} />
        ) : null}
      </body>
    </html>
  );
}
