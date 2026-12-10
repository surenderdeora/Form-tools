/**
 * Compress PDF (AGENTS.md §5, §7, ADR-0068): saved again without losing anything, or brought
 * under a size limit, with the pages saved as pictures only when nothing else gets there. The
 * size presets (compress PDF to 100 KB, …) open it under their limit.
 */
import type { SizePresetPage, ToolDefaults } from '@formtools/shared/tools';
import { PDF_COMPRESS_MODES } from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import type { FieldProblems, FieldSpecs, FieldValues } from './fields';
import type { PresetChoiceSpec } from './preset-choices';
import { fieldText, KB_FIELDS, readKbRange } from './size-settings';

export type CompressPdfDefaults = Extract<ToolDefaults, { readonly engine: 'pdf-compress' }>;

export const COMPRESS_PDF_FIELDS = {
  mode: { kind: 'choice', param: 'mode', options: PDF_COMPRESS_MODES },
  ...KB_FIELDS,
} as const satisfies FieldSpecs;

export type CompressPdfSettings = FieldValues<typeof COMPRESS_PDF_FIELDS>;
export type CompressPdfProblems = FieldProblems<typeof COMPRESS_PDF_FIELDS>;

/** The tool's defaults, or the limit of its size preset page. */
export function compressPdfDefaults(
  defaults: CompressPdfDefaults,
  preset: SizePresetPage | null,
): CompressPdfSettings {
  if (preset?.kind === 'pdf-kb') {
    return { mode: 'target', maxKb: fieldText(preset.maxKb), minKb: fieldText(preset.minKb) };
  }
  return { mode: defaults.mode, maxKb: fieldText(defaults.maxKb), minKb: '' };
}

/** A chosen spec's size limits, under which the PDF is made (ADR-0071). */
export function compressPdfFromPreset(spec: PresetChoiceSpec): Partial<CompressPdfSettings> {
  return { mode: 'target', maxKb: fieldText(spec.maxKb), minKb: fieldText(spec.minKb) };
}

export type CompressPdfJob =
  { readonly kind: 'lossless' } | { readonly kind: 'target'; readonly range: ByteRange };

export type CompressPdfPlan =
  | { readonly ok: true; readonly job: CompressPdfJob }
  | { readonly ok: false; readonly problems: CompressPdfProblems };

/** Lossless needs nothing more; a size limit needs a maximum, and a minimum is optional. */
export function planCompressPdf(settings: CompressPdfSettings): CompressPdfPlan {
  if (settings.mode === 'lossless') return { ok: true, job: { kind: 'lossless' } };
  const problems: CompressPdfProblems = {};
  const range = readKbRange(settings, problems, { max: true, min: false });
  return range === null ? { ok: false, problems } : { ok: true, job: { kind: 'target', range } };
}
