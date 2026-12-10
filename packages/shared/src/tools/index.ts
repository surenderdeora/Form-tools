import { localizePath, ROUTES, type AppPath, type Hub } from '../routes';
import type { Locale } from '../i18n/index';
import type { PresetKind } from '../schemas/presets';
import { PRESET_PAGE_BY_SLUG, SIZE_PRESET_PAGES, type SizePresetPage } from './presets';
import { ALL_TOOLS, getTool, TOOL_REGISTRY } from './registry';
import { TOOL_SLUGS, type ToolDefinition, type ToolSlug } from './types';

export * from './types';
export * from './presets';
export * from './registry';

export function isToolSlug(value: unknown): value is ToolSlug {
  return typeof value === 'string' && (TOOL_SLUGS as readonly string[]).includes(value);
}

export interface VisibilityContext {
  /** True when at least one passport or visa preset is PUBLISHED (the passport photo maker makes both). */
  readonly hasPublishedPassportPresets: boolean;
}

/** What is visible, given the PUBLISHED presets the public settings list (ADR-0071). */
export function visibilityOf(
  publishedPresets: readonly { readonly kind: PresetKind }[],
): VisibilityContext {
  return { hasPublishedPassportPresets: publishedPresets.some((preset) => preset.kind !== 'exam') };
}

export function isToolVisible(tool: ToolDefinition, context: VisibilityContext): boolean {
  return tool.visibility === 'always' || context.hasPublishedPassportPresets;
}

/** Tools listed on a hub, ordered by popularity. */
export function toolsForHub(hub: Hub, context: VisibilityContext): ToolDefinition[] {
  return ALL_TOOLS.filter((tool) => tool.hubs.includes(hub) && isToolVisible(tool, context)).sort(
    (a, b) => a.popularity - b.popularity,
  );
}

/** Related tools that are currently visible (registry order preserved). */
export function relatedTools(slug: ToolSlug, context: VisibilityContext): ToolDefinition[] {
  return getTool(slug)
    .related.map((related) => TOOL_REGISTRY.get(related))
    .filter((tool): tool is ToolDefinition => tool !== undefined && isToolVisible(tool, context));
}

/** Preset pages that belong to a tool (shown as quick links on the tool page). */
export function presetPagesForTool(slug: ToolSlug): SizePresetPage[] {
  return SIZE_PRESET_PAGES.filter((page) => page.tool === slug).sort(
    (a, b) => a.popularity - b.popularity,
  );
}

export interface SearchIndexEntry {
  readonly kind: 'tool' | 'preset';
  readonly slug: string;
  readonly path: AppPath;
  readonly icon: ToolDefinition['icon'];
  readonly terms: readonly string[];
  readonly popularity: number;
}

/** Search index for the command palette and /search (titles are added from the locale catalog). */
export function buildSearchIndex(context: VisibilityContext): SearchIndexEntry[] {
  const tools = ALL_TOOLS.filter((tool) => isToolVisible(tool, context)).map(
    (tool): SearchIndexEntry => ({
      kind: 'tool',
      slug: tool.slug,
      path: ROUTES.tool(tool.slug),
      icon: tool.icon,
      terms: tool.searchTerms,
      popularity: tool.popularity,
    }),
  );
  const presets = SIZE_PRESET_PAGES.map((page): SearchIndexEntry => ({
    kind: 'preset',
    slug: page.slug,
    path: ROUTES.tool(page.slug),
    icon: getTool(page.tool).icon,
    terms: page.searchTerms,
    popularity: 100 + page.popularity,
  }));
  return [...tools, ...presets];
}

/**
 * The slug of every tool and size preset page, visible or not. The web app generates all of them,
 * so a link from the registry always reaches a generated page (a 404 page while the tool is
 * hidden or not built yet; ADR-0064).
 */
export const TOOL_PAGE_SLUGS: readonly string[] = [
  ...TOOL_SLUGS,
  ...SIZE_PRESET_PAGES.map((page) => page.slug),
];

/** Every static tool and preset path for a locale (used by generateStaticParams and the sitemap). */
export function staticToolPaths(locale: Locale, context: VisibilityContext): AppPath[] {
  const toolPaths = ALL_TOOLS.filter((tool) => isToolVisible(tool, context)).map((tool) =>
    localizePath(locale, ROUTES.tool(tool.slug)),
  );
  const presetPaths = SIZE_PRESET_PAGES.map((page) => localizePath(locale, ROUTES.tool(page.slug)));
  return [...toolPaths, ...presetPaths];
}

/** Resolves a top-level slug to a tool or a preset page. */
export function resolveToolPage(
  slug: string,
):
  | { readonly kind: 'tool'; readonly tool: ToolDefinition }
  | { readonly kind: 'preset'; readonly tool: ToolDefinition; readonly preset: SizePresetPage }
  | null {
  if (isToolSlug(slug)) return { kind: 'tool', tool: getTool(slug) };
  const preset = PRESET_PAGE_BY_SLUG.get(slug);
  if (preset === undefined) return null;
  return { kind: 'preset', tool: getTool(preset.tool), preset };
}
