/**
 * Exam, passport and visa pages (AGENTS.md §5, ADR-0071) as data: the preset an address shows,
 * the tool that makes each of its files, and the parts its title is built from. Pure, so the
 * rules are tested without rendering.
 */
import { presetHub, type PresetHub } from '@formtools/shared/routes';
import type { PresetSpec, PublicPreset, SpecKind } from '@formtools/shared/schemas/presets';
import { graphemeLength } from '@formtools/shared/seo';
import type { ToolSlug } from '@formtools/shared/tools';
import { PRESET_CHOICE_FILTERS } from './tool/preset-choices';

/** The published preset whose page `hub` and `slug` name, or null. */
export function presetOfPage(
  presets: readonly PublicPreset[],
  hub: PresetHub,
  slug: string,
): PublicPreset | null {
  return presets.find((preset) => preset.slug === slug && presetHub(preset.kind) === hub) ?? null;
}

/**
 * The tools that make a preset's files on its page. A file goes to the first that can make it
 * (the tools' own filters, ADR-0071): a passport or visa photo of a size that can be made to the
 * passport photo maker, other photos to the photo resizer, ink on paper to the signature resizer,
 * other images to the size tools, and PDFs to compress PDF.
 */
export const PRESET_PAGE_TOOLS = [
  'passport-photo-maker',
  'photo-resizer',
  'signature-resizer',
  'resize-image-to-kb',
  'increase-image-size-kb',
  'compress-pdf',
] as const satisfies readonly ToolSlug[];
export type PresetPageTool = (typeof PRESET_PAGE_TOOLS)[number];

/** The tool that makes a spec on its preset's page, among those `usable` allows; null if none. */
export function presetFileTool(
  spec: PresetSpec,
  preset: PublicPreset,
  usable: (tool: PresetPageTool) => boolean,
): PresetPageTool | null {
  return (
    PRESET_PAGE_TOOLS.find(
      (tool) => usable(tool) && PRESET_CHOICE_FILTERS[tool]?.(spec, preset) === true,
    ) ?? null
  );
}

/** The kinds of file a preset asks for, each once, in the order of its specs. */
export function fileKindsOf(preset: PublicPreset): SpecKind[] {
  return [...new Set(preset.specs.map((spec) => spec.kind))];
}

/**
 * A title that names as many of the kinds of file as fit in `max` graphemes, the first ones
 * first, or `fallback` when not even one does.
 */
export function fittingTitle(
  kinds: readonly SpecKind[],
  title: (kinds: readonly SpecKind[]) => string,
  fallback: string,
  max: number,
): string {
  for (let count = kinds.length; count > 0; count -= 1) {
    const candidate = title(kinds.slice(0, count));
    if (graphemeLength(candidate) <= max) return candidate;
  }
  return fallback;
}

/** The first text that fits in `max` graphemes, or the last one when none does. */
export function firstThatFits(candidates: readonly [string, ...string[]], max: number): string {
  return (
    candidates.find((candidate) => graphemeLength(candidate) <= max) ??
    candidates[candidates.length - 1] ??
    candidates[0]
  );
}

/** The other published presets of a page's hub, the most recently updated first. */
export function otherPresets(
  presets: readonly PublicPreset[],
  preset: PublicPreset,
  limit: number,
): PublicPreset[] {
  const hub = presetHub(preset.kind);
  return presets
    .filter((other) => other.slug !== preset.slug && presetHub(other.kind) === hub)
    .sort((a, b) => compareText(b.updatedAt, a.updatedAt) || compareText(a.slug, b.slug))
    .slice(0, limit);
}

/** Code-point order, for ISO timestamps and slugs (no collation rules). */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
