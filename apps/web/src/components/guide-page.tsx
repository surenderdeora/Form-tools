/**
 * The guides page and each guide (AGENTS.md §5, §8). A guide is server HTML in reading order: the
 * H1, the answer (the guide's first paragraph), what is on the page, the guide itself, the tools
 * it explains, more guides, then when it was last reviewed and its sources. Its Markdown is drawn
 * from an allowlist of elements (`components/markdown.tsx`), so no HTML from the text reaches
 * the page.
 */
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@formtools/shared/i18n';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { absoluteUrl, localizePath, ROUTES } from '@formtools/shared/routes';
import { getTool, isToolVisible } from '@formtools/shared/tools';
import { Container } from '@formtools/ui/components/container';
import { GUIDE_SLUGS, isGuideSlug, toolsOfGuide } from '@/content/guides';
import { toolLinks } from '@/lib/catalog';
import { guideCopy, guideLinks, type GuideLink } from '@/lib/guides';
import { plainText, readMarkdown } from '@/lib/markdown';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { articleNode, jsonLdGraph, organizationNode } from '@/lib/structured-data';
import { BreadcrumbTrail } from './breadcrumb-trail';
import { JsonLd } from './json-ld';
import { MarkdownBlocks } from './markdown';
import { NotFoundView, notFoundMetadata } from './not-found-view';
import { CardGrid, PageHeader, Section, type CardLink } from './page-parts';
import { PageReview } from './page-review';

function guideCard(guide: GuideLink): CardLink {
  return {
    key: guide.slug,
    href: guide.href,
    title: guide.title,
    description: guide.description,
    icon: { guide: true },
  };
}

export async function guidesMetadata(locale: Locale): Promise<Metadata> {
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.guides(),
    title: t('guides.metaTitle'),
    description: t('guides.metaDescription'),
    siteUrl,
    settings,
  });
}

/** Every guide, with what it answers. */
export async function GuidesPage({ locale }: { readonly locale: Locale }) {
  const [{ siteUrl }, t, guides] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
    guideLinks(locale, GUIDE_SLUGS),
  ]);
  return (
    <Container {...pageTypeAttribute('guides-index')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t('pages.guides'), href: localizePath(locale, ROUTES.guides()) },
        ]}
      />
      <PageHeader title={t('guides.title')} lead={t('guides.lead')} />
      <div className="mt-8">
        <CardGrid columns={2} items={guides.map(guideCard)} />
      </div>
    </Container>
  );
}

export async function guideMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const [{ settings, siteUrl }, content] = await Promise.all([
    getPageContext(),
    guideCopy(locale, slug),
  ]);
  if (content === null) return notFoundMetadata();
  return pageMetadata({
    locale,
    path: ROUTES.guide(slug),
    title: content.title,
    description: content.description,
    siteUrl,
    settings,
    type: 'article',
  });
}

export async function GuidePage({
  locale,
  slug,
}: {
  readonly locale: Locale;
  readonly slug: string;
}) {
  const [{ settings, siteUrl, visibility }, content, t] = await Promise.all([
    getPageContext(),
    guideCopy(locale, slug),
    getTranslations({ locale }),
  ]);
  if (content === null || !isGuideSlug(slug)) return <NotFoundView />;
  const document = readMarkdown(content.bodyMarkdown);
  // The first paragraph answers the question (CONTENT_GUIDE.md), so it reads as the lead.
  const [first, ...rest] = document.root.children;
  const lead = first?.type === 'paragraph' ? first : null;
  const body = lead === null ? document.root.children : rest;
  const [tools, others] = await Promise.all([
    toolLinks(
      locale,
      toolsOfGuide(slug)
        .map((tool) => getTool(tool))
        .filter((tool) => isToolVisible(tool, visibility)),
    ),
    guideLinks(
      locale,
      GUIDE_SLUGS.filter((other) => other !== slug),
    ),
  ]);
  const newTab = t('common.newTab');
  const href = localizePath(locale, ROUTES.guide(slug));

  return (
    <Container {...pageTypeAttribute('guide')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t('pages.guides'), href: localizePath(locale, ROUTES.guides()) },
          { name: content.h1, href },
        ]}
      />
      <JsonLd
        data={jsonLdGraph([
          organizationNode(siteUrl, settings),
          articleNode(siteUrl, {
            url: absoluteUrl(siteUrl, href),
            headline: content.h1,
            description: lead === null ? null : plainText(lead).replace(/\s+/gu, ' ').trim(),
            locale,
            dateModified: content.lastReviewed,
          }),
        ])}
      />
      <article className="max-w-3xl">
        <PageHeader title={content.h1} />
        {lead === null ? null : (
          <div className="text-lg text-fg-muted">
            <MarkdownBlocks document={document} blocks={[lead]} locale={locale} newTab={newTab} />
          </div>
        )}
        {document.outline.length === 0 ? null : (
          <nav
            aria-label={t('common.contents')}
            className="mt-8 rounded-lg border border-border bg-surface-raised px-4 py-3"
          >
            <p className="text-sm font-semibold text-fg">{t('common.contents')}</p>
            <ol className="mt-1 text-sm">
              {document.outline.map((heading) => (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    className="flex min-h-11 items-center py-1 text-fg-muted transition-colors hover:text-fg sm:min-h-9"
                  >
                    {heading.text}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <MarkdownBlocks document={document} blocks={body} locale={locale} newTab={newTab} />
      </article>
      {tools.length === 0 ? null : (
        <Section id="guide-tools" title={t('guides.tools')}>
          <CardGrid
            items={tools.map((tool) => ({
              key: tool.slug,
              href: tool.href,
              title: tool.name,
              description: tool.summary,
              icon: { tool: tool.icon },
            }))}
          />
        </Section>
      )}
      {others.length === 0 ? null : (
        <Section id="more-guides" title={t('guides.more')}>
          <CardGrid columns={2} items={others.map(guideCard)} />
        </Section>
      )}
      <PageReview locale={locale} reviewed={content.lastReviewed} sources={content.sources} />
    </Container>
  );
}
