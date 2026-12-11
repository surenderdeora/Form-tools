import { getTranslations } from 'next-intl/server';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES } from '@formtools/shared/i18n';
import {
  absoluteUrl,
  COMPANY_PAGES,
  localizePath,
  POLICY_PAGES,
  ROUTES,
  type AppPath,
  type LegalPage,
} from '@formtools/shared/routes';
import type { PresetKind } from '@formtools/shared/schemas/presets';
import { presetCopy } from '@/components/preset-page';
import { presetLinks } from '@/lib/catalog';
import { guideLinks } from '@/lib/guides';
import { buildLlmsTxt, plainTextResponse, type LlmsLink } from '@/lib/site-files';
import { loadSiteIndex } from '@/lib/site-index';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** The indexable pages for AI tools that read llms.txt (the same list as the sitemap). */
export async function GET(): Promise<Response> {
  const locale = DEFAULT_LOCALE;
  const [{ context, pages }, t] = await Promise.all([loadSiteIndex(), getTranslations({ locale })]);
  const { settings, siteUrl } = context;
  const siteName = settings.branding.siteName;
  const urlOf = (path: AppPath) => absoluteUrl(siteUrl, localizePath(locale, path));
  const [sizes, guides, presets] = await Promise.all([
    presetLinks(
      locale,
      pages.flatMap((page) => (page.kind === 'size-preset' ? [page.preset] : [])),
    ),
    guideLinks(
      locale,
      pages.flatMap((page) => (page.kind === 'guide' ? [page.guide] : [])),
    ),
    Promise.all(
      pages.flatMap((page) =>
        page.kind === 'preset'
          ? [
              presetCopy(locale, page.preset).then((copy) => ({
                kind: page.preset.kind,
                link: { title: copy.h1, url: urlOf(page.path), note: copy.answer },
              })),
            ]
          : [],
      ),
    ),
  ]);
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
  const tools = pages.flatMap((page): LlmsLink[] =>
    page.kind === 'tool'
      ? [
          {
            title: t(`tools.${page.tool.slug}.name`),
            url: urlOf(page.path),
            note: t(`tools.${page.tool.slug}.summary`),
          },
        ]
      : [],
  );
  const presetsOf = (kinds: readonly PresetKind[]): LlmsLink[] =>
    presets.filter((preset) => kinds.includes(preset.kind)).map((preset) => preset.link);
  const guidesIndex = pages.flatMap((page): LlmsLink[] =>
    page.kind === 'guides'
      ? [{ title: t('guides.title'), url: urlOf(page.path), note: t('guides.lead') }]
      : [],
  );
  const trustPages = (group: readonly LegalPage[]) =>
    pages.flatMap((page): LlmsLink[] =>
      page.kind === 'legal' && group.includes(page.page)
        ? [{ title: t(`pages.${page.page}`), url: urlOf(page.path) }]
        : [],
    );
  const languages = LOCALES.map((other): LlmsLink => ({
    title: LOCALE_META[other].nativeName,
    url: absoluteUrl(siteUrl, localizePath(other, ROUTES.home())),
  }));
  return plainTextResponse(
    buildLlmsTxt({
      siteName,
      summary: t('meta.defaultDescription'),
      details: [t('footer.independence', { siteName })],
      sections: [
        { title: t('footer.categories'), links: hubs },
        { title: t('nav.tools'), links: tools },
        {
          title: t('toolPage.sizes'),
          links: sizes.map((size) => ({
            title: size.title,
            url: absoluteUrl(siteUrl, size.href),
            note: size.summary,
          })),
        },
        { title: t('nav.hubs.exams'), links: presetsOf(['exam']) },
        { title: t('nav.hubs.passport-visa-photo'), links: presetsOf(['passport', 'visa']) },
        {
          title: t('pages.guides'),
          links: [
            ...guidesIndex,
            ...guides.map((guide) => ({
              title: guide.title,
              url: absoluteUrl(siteUrl, guide.href),
              note: guide.description,
            })),
          ],
        },
        { title: t('footer.company'), links: trustPages(COMPANY_PAGES) },
        { title: t('footer.legal'), links: trustPages(POLICY_PAGES) },
        { title: t('footer.language'), links: languages },
      ],
    }),
  );
}
