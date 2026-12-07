import type { MetadataRoute } from 'next';
import { getPageContext } from '@/lib/page';
import { indexablePages, sitemapEntries } from '@/lib/site-pages';

/** Same schedule as the pages; the admin's changes revalidate it at once (ADR-0033). */
export const revalidate = 3600;

/** Indexable URLs only, each with its hreflang alternates and a real lastmod when known. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { settings, siteUrl, visibility } = await getPageContext();
  return sitemapEntries(siteUrl, indexablePages(settings, visibility)).map((entry) => ({
    ...entry,
    alternates: { languages: { ...entry.alternates.languages } },
  }));
}
