/**
 * The image converter (AGENTS.md §5, ADR-0064): JPG, PNG or WebP at a chosen quality, at the
 * picture's own size. Transparent pictures stay transparent in PNG and WebP and get a white
 * background in JPG, which cannot be transparent.
 */
import { IMAGE_OUTPUT_FORMATS, type ToolDefaults } from '@formtools/shared/tools';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { DIMENSION_FIELDS, fieldText } from './size-settings';

export type ConvertDefaults = Extract<ToolDefaults, { readonly engine: 'image-convert' }>;

export const CONVERT_FIELDS = {
  format: { kind: 'choice', param: 'fmt', options: IMAGE_OUTPUT_FORMATS },
  /** Encoder quality in percent, as people know it from photo apps. */
  quality: { kind: 'number', param: 'q', min: 1, max: 100, whole: true },
  dpi: DIMENSION_FIELDS.dpi,
} as const satisfies FieldSpecs;

export type ConvertSettings = FieldValues<typeof CONVERT_FIELDS>;
export type ConvertProblems = FieldProblems<typeof CONVERT_FIELDS>;

/** The settings the page starts with: the tool's format and quality, and no DPI written. */
export function convertDefaults(defaults: ConvertDefaults): ConvertSettings {
  return {
    format: defaults.format,
    quality: fieldText(Math.round(defaults.quality * 100)),
    dpi: '',
  };
}

/** PNG is lossless, so it has no quality setting. */
export function usesQuality(format: ConvertSettings['format']): boolean {
  return format !== 'png';
}

export type ConvertPlan =
  | { readonly ok: true; readonly job: ImageJob }
  | { readonly ok: false; readonly problems: ConvertProblems };

/** The engine job for the settings, or what to fix first. */
export function planConvert(settings: ConvertSettings): ConvertPlan {
  const problems: ConvertProblems = {};
  const lossy = usesQuality(settings.format);
  const quality = readNumberField(CONVERT_FIELDS.quality, settings.quality);
  // The quality field is hidden for PNG, so it never stops a conversion to PNG.
  if (lossy && !quality.ok) problems.quality = quality.problem;
  else if (lossy && quality.ok && quality.value === null) problems.quality = { kind: 'required' };
  const dpi = readNumberField(CONVERT_FIELDS.dpi, settings.dpi);
  if (!dpi.ok) problems.dpi = dpi.problem;
  if (!dpi.ok || Object.keys(problems).length > 0) return { ok: false, problems };
  const percent = lossy && quality.ok && quality.value !== null ? quality.value : 100;
  return {
    ok: true,
    job: {
      crop: null,
      width: null,
      height: null,
      fit: 'fill',
      format: settings.format,
      range: null,
      quality: percent / 100,
      lockDimensions: true,
      allowUpscale: false,
      dpi: dpi.value,
      background: 'keep',
    },
  };
}
