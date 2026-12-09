/**
 * The image tools that aim at a file size (resize image to KB, photo resizer, image compressor,
 * increase image size): their settings, the defaults a page or size preset gives them, and the
 * engine job the settings make (AGENTS.md §6–7, ADR-0064).
 */
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import {
  IMAGE_OUTPUT_FORMATS,
  type SizePresetPage,
  type ToolDefaults,
} from '@formtools/shared/tools';
import {
  LENGTH_UNITS,
  maxBytesForKb,
  minBytesForKb,
  toPixels,
  type ByteRange,
} from '@formtools/shared/units';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import {
  readNumberField,
  type FieldProblem,
  type FieldProblems,
  type FieldSpecs,
  type FieldValues,
} from './fields';

export type ImageTargetDefaults = Extract<ToolDefaults, { readonly engine: 'image-target-size' }>;

/** Largest size limit a field accepts, in KB (the largest a preset may state). */
const MAX_KB = 100_000;

/** How the picture fills a size of another shape: cropped, inside a white border, or stretched. */
export const IMAGE_TARGET_FITS = [
  'cover',
  'contain',
  'fill',
] as const satisfies readonly ImageJob['fit'][];

export const IMAGE_TARGET_FIELDS = {
  maxKb: { kind: 'number', param: 'max', min: 0.1, max: MAX_KB, whole: false },
  minKb: { kind: 'number', param: 'min', min: 0.1, max: MAX_KB, whole: false },
  width: { kind: 'number', param: 'w', min: 0.01, max: IMAGE_OUTPUT_LIMITS.maxSide, whole: false },
  height: {
    kind: 'number',
    param: 'h',
    min: 0.01,
    max: IMAGE_OUTPUT_LIMITS.maxSide,
    whole: false,
  },
  unit: { kind: 'choice', param: 'unit', options: LENGTH_UNITS },
  format: { kind: 'choice', param: 'fmt', options: IMAGE_OUTPUT_FORMATS },
  dpi: {
    kind: 'number',
    param: 'dpi',
    min: IMAGE_OUTPUT_LIMITS.minDpi,
    max: IMAGE_OUTPUT_LIMITS.maxDpi,
    whole: true,
  },
  lockDimensions: { kind: 'flag', param: 'exact' },
  allowUpscale: { kind: 'flag', param: 'enlarge' },
  fit: { kind: 'choice', param: 'fit', options: IMAGE_TARGET_FITS },
} as const satisfies FieldSpecs;

export type ImageTargetSettings = FieldValues<typeof IMAGE_TARGET_FIELDS>;
export type ImageTargetProblems = FieldProblems<typeof IMAGE_TARGET_FIELDS>;

function text(value: number | null): string {
  return value === null ? '' : String(value);
}

/** The settings a page starts with: the tool's defaults, then its size preset if it has one. */
export function imageTargetDefaults(
  defaults: ImageTargetDefaults,
  preset: SizePresetPage | null,
): ImageTargetSettings {
  const width = preset?.width ?? defaults.width;
  const height = preset?.height ?? defaults.height;
  const pixelPreset = preset?.kind === 'image-pixels';
  return {
    maxKb: text(preset?.maxKb ?? defaults.maxKb),
    minKb: text(preset === null ? defaults.minKb : preset.minKb),
    width: text(width),
    height: text(height),
    unit: 'px',
    format: defaults.format,
    dpi: text(defaults.dpi),
    // A page that names exact pixels keeps them; otherwise the tool's own choice applies.
    lockDimensions: pixelPreset || defaults.lockDimensions,
    allowUpscale: pixelPreset || defaults.allowUpscale,
    fit: 'cover',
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
  const read = (field: 'maxKb' | 'minKb' | 'width' | 'height' | 'dpi'): number | null => {
    const result = readNumberField(IMAGE_TARGET_FIELDS[field], settings[field]);
    if (result.ok) return result.value;
    problems[field] = result.problem;
    return null;
  };
  const maxKb = read('maxKb');
  const minKb = read('minKb');
  const dpi = read('dpi');
  if (maxKb === null && problems.maxKb === undefined) problems.maxKb = { kind: 'required' };
  if (goal === 'grow' && minKb === null && problems.minKb === undefined) {
    problems.minKb = { kind: 'required' };
  }
  const range = maxKb === null ? null : kbRange(minKb, maxKb);
  if (range !== null && range.minBytes > range.maxBytes) {
    problems.minKb = { kind: 'minAboveMax', minBytes: range.minBytes, maxBytes: range.maxBytes };
  }
  const width = toSide(read('width'), settings, dpi, problems, 'width');
  const height = toSide(read('height'), settings, dpi, problems, 'height');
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

/** The bytes a portal accepts for "between minKb and maxKb", whichever KB it counts in. */
function kbRange(minKb: number | null, maxKb: number): ByteRange {
  return { minBytes: minKb === null ? 0 : minBytesForKb(minKb), maxBytes: maxBytesForKb(maxKb) };
}

function toSide(
  value: number | null,
  settings: ImageTargetSettings,
  dpi: number | null,
  problems: ImageTargetProblems,
  field: 'width' | 'height',
): number | null {
  if (value === null) return null;
  const range = (): FieldProblem => ({
    kind: 'range',
    min: 1,
    max: IMAGE_OUTPUT_LIMITS.maxSide,
    whole: true,
  });
  if (settings.unit === 'px') {
    if (!Number.isInteger(value)) problems[field] = range();
    return Number.isInteger(value) ? value : null;
  }
  if (dpi === null) {
    problems.dpi ??= { kind: 'dpiForUnit' };
    return null;
  }
  const pixels = toPixels(value, settings.unit, dpi);
  if (pixels < 1 || pixels > IMAGE_OUTPUT_LIMITS.maxSide) {
    problems[field] = { kind: 'pixels', pixels, max: IMAGE_OUTPUT_LIMITS.maxSide };
    return null;
  }
  return pixels;
}
