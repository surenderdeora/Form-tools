import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { Container } from '@formtools/ui/components/container';
import { CardGrid, PageHeader, Section } from '@/components/page-parts';
import { SearchForm } from '@/components/search-form';
import { SearchResults } from '@/components/search-results';
import { rankTools, searchEntriesFor, toolLinks } from '@/lib/catalog';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext, resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

const POPULAR_TOOL_COUNT = 8;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/search'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.search(),
    title: t('search.metaTitle'),
    description: t('search.metaDescription'),
    siteUrl,
    settings,
    indexable: false,
  });
}

/** Search results (noindex). Also the target of the browser search box (opensearch.xml). */
export default async function SearchPage({ params }: PageProps<'/[locale]/search'>) {
  const locale = await resolveLocale(params);
  const [{ visibility }, t] = await Promise.all([getPageContext(), getTranslations({ locale })]);
  const [entries, popular] = await Promise.all([
    searchEntriesFor(locale, visibility),
    toolLinks(locale, rankTools(visibility).slice(0, POPULAR_TOOL_COUNT)),
  ]);
  const action = localizePath(locale, ROUTES.search());
  const formLabels = { label: t('search.label'), submit: t('search.submit') };

  return (
    <Container {...pageTypeAttribute('search')} className="pb-16">
      <PageHeader title={t('search.title')}>
        <div className="mt-6">
          <Suspense
            fallback={<SearchForm id="search-page-query" action={action} labels={formLabels} />}
          >
            <SearchResults
              action={action}
              entries={entries}
              labels={{
                ...formLabels,
                // Placeholders stay for the browser to fill in with the query.
                resultsFor: t('search.resultsFor', { query: '{query}' }),
                empty: t('search.empty', { query: '{query}' }),
              }}
            />
          </Suspense>
        </div>
      </PageHeader>
      <Section id="search-popular" title={t('search.popular')}>
        <CardGrid
          items={popular.map((tool) => ({
            key: tool.slug,
            href: tool.href,
            title: tool.name,
            description: tool.summary,
            icon: { tool: tool.icon },
          }))}
        />
      </Section>
    </Container>
  );
}
