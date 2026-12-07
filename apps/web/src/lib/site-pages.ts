/**
 * The indexable pages (AGENTS.md §8). The sitemap and llms.txt list exactly these, in every
 * locale, so a page that is noindex or does not exist yet (search, offline, a hidden hub) can
 * never appear in them. Tool, preset, exam and guide pages join this list as they are built.
 */
import type { DayKey } from '@formtools/shared/dates';
import { DEFAULT_LOCALE, LOCALES } from '@formtools/shared/i18n';
import {
  absoluteUrl,
  LEGAL_PAGES,
  localizePath,
  ROUTES,
  type AppPath,
  type Hub,
  type LegalPage,
} from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import type { VisibilityContext } from '@formtools/shared/tools';
import { LEGAL_DOCUMENT_IDS, legalDocument, legalFactsFrom } from '@/content/legal';
import { visibleHubs } from './catalog';
import { alternateLanguages } from './metadata';

export type IndexablePage =
  | { readonly kind: 'home'; readonly path: AppPath; readonly lastModified: DayKey | null }
  | {
      readonly kind: 'hub';
      readonly hub: Hub;
      readonly path: AppPath;
      readonly lastModified: DayKey | null;
    }
  | {
      readonly kind: 'legal';
      readonly page: LegalPage;
      readonly path: AppPath;
      readonly lastModified: DayKey | null;
    };

/** Policies carry the owner's effective date; pages without a known date get no lastmod. */
function legalLastModified(page: LegalPage, settings: PublicSettings): DayKey | null {
  const id = LEGAL_DOCUMENT_IDS.find((candidate) => candidate === page);
  if (id === undefined) return null;
  const dated = legalDocument(DEFAULT_LOCALE, id, legalFactsFrom(settings)).dated;
  return dated ? settings.legal.effectiveDate : null;
}

export function indexablePages(
  settings: PublicSettings,
  visibility: VisibilityContext,
): IndexablePage[] {
  return [
    { kind: 'home', path: ROUTES.home(), lastModified: null },
    ...visibleHubs(visibility).map((hub): IndexablePage => ({
      kind: 'hub',
      hub,
      path: ROUTES.hub(hub),
      lastModified: null,
    })),
    ...LEGAL_PAGES.map((page): IndexablePage => ({
      kind: 'legal',
      page,
      path: ROUTES.legal(page),
      lastModified: legalLastModified(page, settings),
    })),
  ];
}

export interface SitemapEntry {
  readonly url: string;
  readonly lastModified?: DayKey;
  readonly alternates: { readonly languages: Readonly<Record<string, string>> };
}

/** One entry per page and locale, each listing every language version (Google's hreflang rule). */
export function sitemapEntries(siteUrl: string, pages: readonly IndexablePage[]): SitemapEntry[] {
  return pages.flatMap((page) =>
    LOCALES.map((locale) => ({
      url: absoluteUrl(siteUrl, localizePath(locale, page.path)),
      ...(page.lastModified === null ? {} : { lastModified: page.lastModified }),
      alternates: { languages: alternateLanguages(siteUrl, page.path) },
    })),
  );
}
