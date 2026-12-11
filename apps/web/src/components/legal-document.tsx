/**
 * Legal and trust pages (AGENTS.md §5): the typed documents from `content/legal`, filled from
 * Settings and rendered as plain server HTML. The table of contents is a disclosure on phones
 * and a sticky list beside the text on wide screens. These pages never carry ads (AGENTS.md §9).
 */
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Fragment, type ReactNode } from 'react';
import { POLICY_LINKS } from '@formtools/shared/constants';
import { formatDisplayDay } from '@formtools/shared/dates';
import type { Locale } from '@formtools/shared/i18n';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { Container } from '@formtools/ui/components/container';
import {
  legalDocument,
  legalFactsFrom,
  type Block,
  type Inline,
  type LegalDocumentId,
} from '@/content/legal';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext } from '@/lib/page';
import { BreadcrumbTrail } from './breadcrumb-trail';
import { PageHeader } from './page-parts';

export async function legalMetadata(id: LegalDocumentId, locale: Locale): Promise<Metadata> {
  const { settings, siteUrl } = await getPageContext();
  const document = legalDocument(locale, id, legalFactsFrom(settings));
  return pageMetadata({
    locale,
    path: ROUTES.legal(id),
    title: document.metaTitle,
    description: document.metaDescription,
    siteUrl,
    settings,
  });
}

function inlineKey(inline: Inline): string {
  if (typeof inline === 'string') return inline;
  switch (inline.kind) {
    case 'page':
      return `page:${inline.page}:${inline.text}`;
    case 'external':
      return `external:${inline.policy}:${inline.text}`;
    case 'email':
      return `email:${inline.address}`;
    case 'code':
      return `code:${inline.text}`;
  }
}

function blockKey(block: Block): string {
  return block.kind === 'paragraph'
    ? block.content.map(inlineKey).join('')
    : block.items.map((item) => item.map(inlineKey).join('')).join('\n');
}

/** React keys derived from the content (repeats get a counter), never from list positions. */
function keyed<T>(items: readonly T[], keyOf: (item: T) => string): [string, T][] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = keyOf(item);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return [count === 1 ? base : `${base}~${String(count)}`, item];
  });
}

function InlineRun({ inline, locale }: { readonly inline: Inline; readonly locale: Locale }) {
  if (typeof inline === 'string') return inline;
  switch (inline.kind) {
    case 'page':
      return <Link href={localizePath(locale, ROUTES.legal(inline.page))}>{inline.text}</Link>;
    case 'external':
      return <a href={POLICY_LINKS[inline.policy]}>{inline.text}</a>;
    case 'email':
      return <a href={`mailto:${inline.address}`}>{inline.address}</a>;
    case 'code':
      return (
        <code className="rounded-sm bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.875em]">
          {inline.text}
        </code>
      );
  }
}

function InlineContent({
  content,
  locale,
}: {
  readonly content: readonly Inline[];
  readonly locale: Locale;
}): ReactNode {
  return keyed(content, inlineKey).map(([key, inline]) => (
    <Fragment key={key}>
      <InlineRun inline={inline} locale={locale} />
    </Fragment>
  ));
}

function BlockContent({ block, locale }: { readonly block: Block; readonly locale: Locale }) {
  if (block.kind === 'paragraph') {
    return (
      <p>
        <InlineContent content={block.content} locale={locale} />
      </p>
    );
  }
  return (
    <ul>
      {keyed(block.items, (item) => item.map(inlineKey).join('')).map(([key, item]) => (
        <li key={key}>
          <InlineContent content={item} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

function ContentsList({
  sections,
}: {
  readonly sections: readonly { readonly id: string; readonly title: string }[];
}) {
  return (
    <ol className="text-sm">
      {sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="flex min-h-11 items-center py-1 text-fg-muted transition-colors hover:text-fg lg:min-h-9"
          >
            {section.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

export async function LegalDocumentPage({
  id,
  locale,
}: {
  readonly id: LegalDocumentId;
  readonly locale: Locale;
}) {
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  const document = legalDocument(locale, id, legalFactsFrom(settings));
  const { effectiveDate } = settings.legal;
  const updated =
    document.dated && effectiveDate !== null ? formatDisplayDay(effectiveDate, locale) : null;

  return (
    <Container {...pageTypeAttribute('legal')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t(`pages.${id}`), href: localizePath(locale, ROUTES.legal(id)) },
        ]}
      />
      <PageHeader title={document.title} lead={document.lead}>
        {updated === null ? null : (
          <p className="mt-4 text-sm text-fg-subtle">{t('legal.updated', { date: updated })}</p>
        )}
      </PageHeader>
      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-16">
        <nav aria-label={t('common.contents')} className="lg:hidden">
          <details className="group rounded-lg border border-border bg-surface-raised">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 font-medium [&::-webkit-details-marker]:hidden">
              {t('common.contents')}
              <ChevronRight
                aria-hidden="true"
                className="size-5 shrink-0 text-fg-subtle transition-transform group-open:rotate-90"
              />
            </summary>
            <div className="px-4 pb-3">
              <ContentsList sections={document.sections} />
            </div>
          </details>
        </nav>
        <article className="prose-content mt-8 lg:mt-0">
          {document.sections.map((section) => (
            <section key={section.id} aria-labelledby={section.id}>
              <h2 id={section.id}>{section.title}</h2>
              {keyed(section.blocks, blockKey).map(([key, block]) => (
                <BlockContent key={key} block={block} locale={locale} />
              ))}
            </section>
          ))}
        </article>
        <nav aria-label={t('common.contents')} className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-sm font-semibold text-fg">{t('common.contents')}</p>
            <div className="mt-2">
              <ContentsList sections={document.sections} />
            </div>
          </div>
        </nav>
      </div>
    </Container>
  );
}
