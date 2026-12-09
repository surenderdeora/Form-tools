import type { Metadata } from 'next';
import { isLocale } from '@formtools/shared/i18n';
import { TOOL_PAGE_SLUGS } from '@formtools/shared/tools';
import { ToolPage, toolPageMetadata } from '@/components/tool-page';
import { resolveLocale } from '@/lib/page';

/**
 * Every tool and size preset slug is generated, and one without a page (hidden, or not built
 * yet) renders the prerendered 404 view. A slug outside the list reaches the fallback 404
 * (ADR-0042), which Next.js 16.5 serves to client prefetches as a redirect loop (ADR-0064), so
 * nothing the site links to may be left out.
 */
export const dynamicParams = false;

export function generateStaticParams({
  params,
}: {
  readonly params: { readonly locale: string };
}): { slug: string }[] {
  return isLocale(params.locale) ? TOOL_PAGE_SLUGS.map((slug) => ({ slug })) : [];
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/[slug]'>): Promise<Metadata> {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return toolPageMetadata(locale, slug);
}

export default async function Page({ params }: PageProps<'/[locale]/[slug]'>) {
  const [locale, { slug }] = await Promise.all([resolveLocale(params), params]);
  return <ToolPage locale={locale} slug={slug} />;
}
