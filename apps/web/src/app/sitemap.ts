import type { MetadataRoute } from 'next';
import { loadSiteIndex } from '@/lib/site-index';
import { sitemapEntries } from '@/lib/site-pages';

/** Same schedule as the pages; the admin's changes revalidate it at once (ADR-0033). */
export const revalidate = 3600;

/** Indexable URLs only, each with its hreflang alternates and a real lastmod when known. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { context, pages } = await loadSiteIndex();
  return sitemapEntries(context.siteUrl, pages).map((entry) => ({
    ...entry,
    alternates: { languages: { ...entry.alternates.languages } },
  }));
}
