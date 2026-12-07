/**
 * The 404 page (AGENTS.md §5: search + popular tools; logged through data-page-type).
 *
 * When a page throws notFound(), Next.js 16 answers with an empty error document and draws the
 * not-found UI only after JavaScript loads. NotFoundView avoids that (ADR-0042): it renders the
 * UI as ordinary, prerendered page content and throws notFound() inside a Suspense boundary,
 * which Next.js turns into status 404 while keeping the HTML outside the boundary. In the
 * browser NotFoundStatus catches that error again itself, so the hydrated page stays in place
 * instead of being swapped for a copy (ADR-0046).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { buttonClassName } from '@formtools/ui/components/button';
import { Container } from '@formtools/ui/components/container';
import { rankTools, toolLinks } from '@/lib/catalog';
import { composeTitle } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { NotFoundStatus } from './not-found-status';
import { CardGrid, PageHeader, Section } from './page-parts';
import { SearchButton } from './search-button';

const POPULAR_TOOL_COUNT = 6;

/** Localized title (Next.js adds `noindex` to every response with status 404). */
export async function notFoundMetadata(): Promise<Metadata> {
  const [{ settings }, t] = await Promise.all([getPageContext(), getTranslations()]);
  return {
    title: { absolute: composeTitle(t('notFound.metaTitle'), settings.branding.siteName) },
  };
}

/** The visible 404 UI, in the locale of the current route. */
export async function NotFoundContent() {
  const locale = await getLocale();
  const [{ visibility }, t] = await Promise.all([getPageContext(), getTranslations()]);
  const popular = await toolLinks(locale, rankTools(visibility).slice(0, POPULAR_TOOL_COUNT));

  return (
    <Container {...pageTypeAttribute('not-found')} className="pb-16">
      <PageHeader title={t('notFound.title')} lead={t('notFound.body')}>
        <div className="mt-6">
          <SearchButton
            href={localizePath(locale, ROUTES.search())}
            label={t('palette.trigger')}
            variant="hero"
          />
        </div>
      </PageHeader>
      <Section id="not-found-popular" title={t('notFound.popular')} className="mt-10">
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
      <p className="mt-10">
        <Link
          href={localizePath(locale, ROUTES.home())}
          className={buttonClassName({ variant: 'secondary' })}
        >
          {t('notFound.homeLink')}
        </Link>
      </p>
    </Container>
  );
}

/** A whole 404 response: the UI above, served with status 404. */
export function NotFoundView() {
  return (
    <>
      <NotFoundContent />
      <NotFoundStatus />
    </>
  );
}
