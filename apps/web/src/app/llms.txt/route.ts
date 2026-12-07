import { getTranslations } from 'next-intl/server';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES } from '@formtools/shared/i18n';
import {
  absoluteUrl,
  COMPANY_PAGES,
  localizePath,
  POLICY_PAGES,
  ROUTES,
  type LegalPage,
} from '@formtools/shared/routes';
import { getPageContext } from '@/lib/page';
import { buildLlmsTxt, plainTextResponse, type LlmsLink } from '@/lib/site-files';
import { indexablePages } from '@/lib/site-pages';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** The indexable pages for AI tools that read llms.txt (the same list as the sitemap). */
export async function GET(): Promise<Response> {
  const [{ settings, siteUrl, visibility }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale: DEFAULT_LOCALE }),
  ]);
  const siteName = settings.branding.siteName;
  const pages = indexablePages(settings, visibility);
  const urlOf = (path: `/${string}`) => absoluteUrl(siteUrl, localizePath(DEFAULT_LOCALE, path));
  const hubs = pages.flatMap((page): LlmsLink[] =>
    page.kind === 'hub'
      ? [
          {
            title: t(`hubs.${page.hub}.title`),
            url: urlOf(page.path),
            note: t(`hubs.${page.hub}.lead`),
          },
        ]
      : [],
  );
  const trustPages = (group: readonly LegalPage[]) =>
    pages.flatMap((page): LlmsLink[] =>
      page.kind === 'legal' && group.includes(page.page)
        ? [{ title: t(`pages.${page.page}`), url: urlOf(page.path) }]
        : [],
    );
  const languages = LOCALES.map((locale): LlmsLink => ({
    title: LOCALE_META[locale].nativeName,
    url: absoluteUrl(siteUrl, localizePath(locale, ROUTES.home())),
  }));
  return plainTextResponse(
    buildLlmsTxt({
      siteName,
      summary: t('meta.defaultDescription'),
      details: [t('footer.independence', { siteName })],
      sections: [
        { title: t('footer.categories'), links: hubs },
        { title: t('footer.company'), links: trustPages(COMPANY_PAGES) },
        { title: t('footer.legal'), links: trustPages(POLICY_PAGES) },
        { title: t('footer.language'), links: languages },
      ],
    }),
  );
}
