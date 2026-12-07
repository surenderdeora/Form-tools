/**
 * Localized views of the tool registry (AGENTS.md §4): navigation, cards, the search index and
 * size labels are all generated from it here, so pages never list tools by hand.
 */
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@formtools/shared/i18n';
import { HUBS, localizePath, ROUTES, type AppPath, type Hub } from '@formtools/shared/routes';
import {
  ALL_TOOLS,
  buildSearchIndex,
  isToolSlug,
  isToolVisible,
  PRESET_PAGE_BY_SLUG,
  SIZE_PRESET_PAGES,
  TOOL_CATEGORIES,
  toolsForHub,
  type SizePresetPage,
  type ToolDefinition,
  type ToolIcon,
  type ToolSlug,
  type VisibilityContext,
} from '@formtools/shared/tools';
import type { SearchEntry } from './search';

/** Root translator (explicit locale, no namespace): keys are full paths such as `tools.x.name`. */
type Translator = Awaited<ReturnType<typeof getTranslations<never>>>;

export interface ToolLink {
  readonly slug: ToolSlug;
  readonly name: string;
  readonly summary: string;
  readonly href: AppPath;
  readonly icon: ToolIcon;
}

export interface HubLink {
  readonly hub: Hub;
  readonly name: string;
  readonly summary: string;
  readonly href: AppPath;
  readonly tools: readonly ToolLink[];
}

export interface PresetLink {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly href: AppPath;
}

/** Hubs that group tools by what they work on (the others group them by the form they serve). */
export const CATEGORY_HUBS: readonly Hub[] = ['image-tools', 'pdf-tools', 'calculators'];

/** The passport hub is listed only once a passport or visa preset is published. */
export function visibleHubs(context: VisibilityContext): Hub[] {
  return HUBS.filter((hub) => hub !== 'passport-visa-photo' || context.hasPublishedPassportPresets);
}

/** Across categories: the most popular tool of each category first, then the second, … */
export function rankTools(context: VisibilityContext): ToolDefinition[] {
  return ALL_TOOLS.filter((tool) => isToolVisible(tool, context)).sort(
    (a, b) =>
      a.popularity - b.popularity ||
      TOOL_CATEGORIES.indexOf(a.category) - TOOL_CATEGORIES.indexOf(b.category),
  );
}

/** Preset pages of the given kinds, most popular first (ties keep the order of `kinds`). */
export function popularPresetPages(kinds: readonly SizePresetPage['kind'][]): SizePresetPage[] {
  return SIZE_PRESET_PAGES.filter((page) => kinds.includes(page.kind)).sort(
    (a, b) => a.popularity - b.popularity || kinds.indexOf(a.kind) - kinds.indexOf(b.kind),
  );
}

function toolLink(t: Translator, locale: Locale, tool: ToolDefinition): ToolLink {
  return {
    slug: tool.slug,
    name: t(`tools.${tool.slug}.name`),
    summary: t(`tools.${tool.slug}.summary`),
    href: localizePath(locale, ROUTES.tool(tool.slug)),
    icon: tool.icon,
  };
}

/** "20 KB" or "1 MB" (preset pages use decimal megabytes, matching their URLs). */
function sizeLabel(t: Translator, kb: number): string {
  return kb >= 1000 && kb % 1000 === 0
    ? t('units.mb', { value: kb / 1000 })
    : t('units.kb', { value: kb });
}

function presetText(t: Translator, page: SizePresetPage): { title: string; summary: string } {
  if (page.kind === 'image-pixels') {
    const values = { width: page.width ?? 0, height: page.height ?? 0 };
    return {
      title: t('presetPages.title.image-pixels', values),
      summary: t('presetPages.summary.image-pixels', values),
    };
  }
  const size = sizeLabel(t, page.maxKb ?? 0);
  return {
    title: t(`presetPages.title.${page.kind}`, { size }),
    summary: t(`presetPages.summary.${page.kind}`, { size }),
  };
}

export async function toolLinks(
  locale: Locale,
  tools: readonly ToolDefinition[],
): Promise<ToolLink[]> {
  const t = await getTranslations({ locale });
  return tools.map((tool) => toolLink(t, locale, tool));
}

export async function hubLinks(locale: Locale, context: VisibilityContext): Promise<HubLink[]> {
  const t = await getTranslations({ locale });
  return visibleHubs(context).map((hub) => ({
    hub,
    name: t(`nav.hubs.${hub}`),
    summary: t(`nav.hubSummaries.${hub}`),
    href: localizePath(locale, ROUTES.hub(hub)),
    tools: toolsForHub(hub, context).map((tool) => toolLink(t, locale, tool)),
  }));
}

export async function presetLinks(
  locale: Locale,
  pages: readonly SizePresetPage[],
): Promise<PresetLink[]> {
  const t = await getTranslations({ locale });
  return pages.map((page) => ({
    slug: page.slug,
    ...presetText(t, page),
    href: localizePath(locale, ROUTES.tool(page.slug)),
  }));
}

export async function searchEntriesFor(
  locale: Locale,
  context: VisibilityContext,
): Promise<SearchEntry[]> {
  const t = await getTranslations({ locale });
  return buildSearchIndex(context).flatMap((entry): SearchEntry[] => {
    const preset = PRESET_PAGE_BY_SLUG.get(entry.slug);
    let text: { title: string; summary: string } | null = null;
    if (preset !== undefined) {
      text = presetText(t, preset);
    } else if (isToolSlug(entry.slug)) {
      text = { title: t(`tools.${entry.slug}.name`), summary: t(`tools.${entry.slug}.summary`) };
    }
    if (text === null) return [];
    return [
      {
        id: entry.slug,
        kind: entry.kind,
        title: text.title,
        description: text.summary,
        href: localizePath(locale, entry.path),
        icon: entry.icon,
        terms: entry.terms,
        popularity: entry.popularity,
      },
    ];
  });
}
