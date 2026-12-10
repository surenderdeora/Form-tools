/**
 * The image tools that aim at a file size (resize image to KB, photo resizer, image compressor,
 * increase image size): their settings, the defaults a page or size preset gives them, and the
 * engine job the settings make (AGENTS.md §6–7, ADR-0064).
 */
import {
  IMAGE_OUTPUT_FORMATS,
  type SizePresetPage,
  type ToolDefaults,
} from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import type { FieldProblems, FieldSpecs, FieldValues } from './fields';
import { presetDimensions, presetImageFormat, type PresetChoiceSpec } from './preset-choices';
import {
  DIMENSION_FIELDS,
  fieldText,
  KB_FIELDS,
  readDimensions,
  readKbRange,
} from './size-settings';

export type ImageTargetDefaults = Extract<ToolDefaults, { readonly engine: 'image-target-size' }>;

/** How the picture fills a size of another shape: cropped, inside a white border, or stretched. */
export const IMAGE_TARGET_FITS = [
  'cover',
  'contain',
  'fill',
] as const satisfies readonly ImageJob['fit'][];

export const IMAGE_TARGET_FIELDS = {
  ...KB_FIELDS,
  ...DIMENSION_FIELDS,
  format: { kind: 'choice', param: 'fmt', options: IMAGE_OUTPUT_FORMATS },
  lockDimensions: { kind: 'flag', param: 'exact' },
  allowUpscale: { kind: 'flag', param: 'enlarge' },
  fit: { kind: 'choice', param: 'fit', options: IMAGE_TARGET_FITS },
} as const satisfies FieldSpecs;

export type ImageTargetSettings = FieldValues<typeof IMAGE_TARGET_FIELDS>;
export type ImageTargetProblems = FieldProblems<typeof IMAGE_TARGET_FIELDS>;

/** The settings a page starts with: the tool's defaults, then its size preset if it has one. */
export function imageTargetDefaults(
  defaults: ImageTargetDefaults,
  preset: SizePresetPage | null,
): ImageTargetSettings {
  const pixelPreset = preset?.kind === 'image-pixels';
  return {
    maxKb: fieldText(preset?.maxKb ?? defaults.maxKb),
    minKb: fieldText(preset === null ? defaults.minKb : preset.minKb),
    width: fieldText(preset?.width ?? defaults.width),
    height: fieldText(preset?.height ?? defaults.height),
    unit: 'px',
    format: defaults.format,
    dpi: fieldText(defaults.dpi),
    // A page that names exact pixels keeps them; otherwise the tool's own choice applies.
    lockDimensions: pixelPreset || defaults.lockDimensions,
    allowUpscale: pixelPreset || defaults.allowUpscale,
    fit: 'cover',
  };
}

/**
 * The fields a chosen exam, passport or visa spec sets (ADR-0071): its sizes, its dimensions
 * (kept exactly, enlarging allowed, when it gives both sides) and its format. A spec without a
 * maximum keeps the tool's.
 */
export function imageTargetFromPreset(spec: PresetChoiceSpec): Partial<ImageTargetSettings> {
  const size = presetDimensions(spec, { dpiFallback: true });
  return {
    ...(spec.maxKb === null ? {} : { maxKb: fieldText(spec.maxKb) }),
    minKb: fieldText(spec.minKb),
    unit: size.unit,
    width: size.width,
    height: size.height,
    dpi: size.dpi,
    ...(size.exact ? { lockDimensions: true, allowUpscale: true } : {}),
    format: presetImageFormat(spec),
  };
}

export type ImageTargetPlan =
  | { readonly ok: true; readonly job: ImageJob; readonly range: ByteRange }
  | { readonly ok: false; readonly problems: ImageTargetProblems };

/**
 * The engine job for the settings, or what to fix first. Tools whose goal is to grow a file
 * need its minimum size.
 */
export function planImageTarget(
  settings: ImageTargetSettings,
  goal: ImageTargetDefaults['goal'],
): ImageTargetPlan {
  const problems: ImageTargetProblems = {};
  const range = readKbRange(settings, problems, { max: true, min: goal === 'grow' });
  const { width, height, dpi } = readDimensions(settings, problems);
  if (range === null || Object.keys(problems).length > 0) return { ok: false, problems };
  return {
    ok: true,
    range,
    job: {
      crop: null,
      width,
      height,
      fit: settings.fit,
      format: settings.format,
      range,
      // Unused: with a size range the engine searches for the quality itself.
      quality: 1,
      lockDimensions: settings.lockDimensions && (width !== null || height !== null),
      allowUpscale: settings.allowUpscale,
      dpi,
      background: 'white',
    },
  };
}
