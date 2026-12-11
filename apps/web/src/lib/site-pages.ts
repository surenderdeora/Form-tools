/**
 * The indexable pages (AGENTS.md §8). The sitemap and llms.txt list exactly these, in every
 * locale, so a page that is noindex or does not exist (search, offline, a hidden tool or hub, a
 * preset that is not published) can never appear in them.
 */
import type { DayKey } from '@formtools/shared/dates';
import { DEFAULT_LOCALE, LOCALES } from '@formtools/shared/i18n';
import {
  absoluteUrl,
  LEGAL_PAGES,
  localizePath,
  presetPath,
  ROUTES,
  type AppPath,
  type Hub,
  type LegalPage,
} from '@formtools/shared/routes';
import type { PublicPreset } from '@formtools/shared/schemas/presets';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import {
  TOOL_PAGE_SLUGS,
  type SizePresetPage,
  type ToolDefinition,
  type VisibilityContext,
} from '@formtools/shared/tools';
import { GUIDE_SLUGS, type GuideSlug } from '@/content/guides';
import { LEGAL_DOCUMENT_IDS, legalDocument, legalFactsFrom } from '@/content/legal';
import { visibleHubs } from './catalog';
import { alternateLanguages } from './metadata';
import { publicToolPage } from './tool-pages';

/**
 * When a page last changed, in W3C Datetime form: a day such as `2026-12-11`, or an ISO 8601
 * instant for a page made from the admin's data. Null when no real date is known: no lastmod.
 */
export type LastModified = string | null;

export type IndexablePage = { readonly path: AppPath; readonly lastModified: LastModified } & (
  | { readonly kind: 'home' }
  | { readonly kind: 'hub'; readonly hub: Hub }
  | { readonly kind: 'tool'; readonly tool: ToolDefinition }
  | { readonly kind: 'size-preset'; readonly preset: SizePresetPage }
  | { readonly kind: 'preset'; readonly preset: PublicPreset }
  | { readonly kind: 'guides' }
  | { readonly kind: 'guide'; readonly guide: GuideSlug }
  | { readonly kind: 'legal'; readonly page: LegalPage }
);

/** What the list needs besides Settings, loaded by the routes that serve it. */
export interface SiteContent {
  /** The PUBLISHED exam, passport and visa presets. */
  readonly presets: readonly PublicPreset[];
  /** The day each guide was last reviewed (`guideReviewDays`). */
  readonly guideReviews: ReadonlyMap<GuideSlug, DayKey>;
}

/** Policies carry the owner's effective date; pages without a known date get no lastmod. */
function legalLastModified(page: LegalPage, settings: PublicSettings): DayKey | null {
  const id = LEGAL_DOCUMENT_IDS.find((candidate) => candidate === page);
  if (id === undefined) return null;
  const dated = legalDocument(DEFAULT_LOCALE, id, legalFactsFrom(settings)).dated;
  return dated ? settings.legal.effectiveDate : null;
}

/** Tool and size preset pages that exist in every locale, dated by their last review. */
function toolPages(visibility: VisibilityContext): IndexablePage[] {
  return TOOL_PAGE_SLUGS.flatMap((slug): IndexablePage[] => {
    const page = publicToolPage(slug, DEFAULT_LOCALE, visibility);
    const missing = LOCALES.some((locale) => publicToolPage(slug, locale, visibility) === null);
    if (page === null || missing) return [];
    const path = ROUTES.tool(slug);
    return [
      page.kind === 'tool'
        ? { kind: 'tool', tool: page.tool, path, lastModified: page.tool.lastReviewed }
        : {
            kind: 'size-preset',
            preset: page.preset,
            path,
            lastModified: page.preset.lastReviewed,
          },
    ];
  });
}

/**
 * Pages of published presets, dated by their last change. The proxy lets through only the presets
 * the settings list (ADR-0071) and a page renders only a preset the presets list, so a page is
 * listed only when both name it.
 */
function presetPages(settings: PublicSettings, presets: readonly PublicPreset[]): IndexablePage[] {
  const routed = new Set(
    settings.publishedPresets.map((preset) => presetPath(preset.kind, preset.slug)),
  );
  return presets.flatMap((preset): IndexablePage[] => {
    const path = presetPath(preset.kind, preset.slug);
    return routed.has(path)
      ? [{ kind: 'preset', preset, path, lastModified: preset.updatedAt }]
      : [];
  });
}

export function indexablePages(
  settings: PublicSettings,
  visibility: VisibilityContext,
  content: SiteContent,
): IndexablePage[] {
  return [
    { kind: 'home', path: ROUTES.home(), lastModified: null },
    ...visibleHubs(visibility).map((hub): IndexablePage => ({
      kind: 'hub',
      hub,
      path: ROUTES.hub(hub),
      lastModified: null,
    })),
    ...toolPages(visibility),
    ...presetPages(settings, content.presets),
    { kind: 'guides', path: ROUTES.guides(), lastModified: null },
    ...GUIDE_SLUGS.map((guide): IndexablePage => ({
      kind: 'guide',
      guide,
      path: ROUTES.guide(guide),
      lastModified: content.guideReviews.get(guide) ?? null,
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
  readonly lastModified?: string;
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
