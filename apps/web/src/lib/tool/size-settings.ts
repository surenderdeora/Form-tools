/**
 * Settings that several image tools share (AGENTS.md §6–7, ADR-0064): a file size between a
 * minimum and a maximum in KB, and dimensions in pixels, centimetres, millimetres or inches with
 * the DPI that turns physical sizes into pixels.
 */
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import {
  LENGTH_UNITS,
  maxBytesForKb,
  minBytesForKb,
  toPixels,
  type ByteRange,
} from '@formtools/shared/units';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';

/** Largest size limit a field accepts, in KB (the largest a preset may state). */
const MAX_KB = 100_000;

export const KB_FIELDS = {
  maxKb: { kind: 'number', param: 'max', min: 0.1, max: MAX_KB, whole: false },
  minKb: { kind: 'number', param: 'min', min: 0.1, max: MAX_KB, whole: false },
} as const satisfies FieldSpecs;

export const DIMENSION_FIELDS = {
  width: { kind: 'number', param: 'w', min: 0.01, max: IMAGE_OUTPUT_LIMITS.maxSide, whole: false },
  height: {
    kind: 'number',
    param: 'h',
    min: 0.01,
    max: IMAGE_OUTPUT_LIMITS.maxSide,
    whole: false,
  },
  unit: { kind: 'choice', param: 'unit', options: LENGTH_UNITS },
  dpi: {
    kind: 'number',
    param: 'dpi',
    min: IMAGE_OUTPUT_LIMITS.minDpi,
    max: IMAGE_OUTPUT_LIMITS.maxDpi,
    whole: true,
  },
} as const satisfies FieldSpecs;

export type KbSettings = FieldValues<typeof KB_FIELDS>;
export type DimensionSettings = FieldValues<typeof DIMENSION_FIELDS>;
export type KbProblems = FieldProblems<typeof KB_FIELDS>;
export type DimensionProblems = FieldProblems<typeof DIMENSION_FIELDS>;

/** A number setting as the text of its field: empty when there is none. */
export function fieldText(value: number | null): string {
  return value === null ? '' : String(value);
}

/** The bytes a portal accepts for "between minKb and maxKb", whichever KB it counts in. */
export function kbRange(minKb: number | null, maxKb: number): ByteRange {
  return { minBytes: minKb === null ? 0 : minBytesForKb(minKb), maxBytes: maxBytesForKb(maxKb) };
}

/**
 * The byte range of the KB fields, or null while there is none: a field has a problem (written
 * to `problems`) or both are empty. An empty field is a problem only where `required` says so;
 * a minimum alone (where the maximum is optional) has no upper bound.
 */
export function readKbRange(
  settings: KbSettings,
  problems: KbProblems,
  required: { readonly max: boolean; readonly min: boolean },
): ByteRange | null {
  const read = (field: keyof KbSettings): number | null => {
    const result = readNumberField(KB_FIELDS[field], settings[field]);
    if (result.ok) return result.value;
    problems[field] = result.problem;
    return null;
  };
  const maxKb = read('maxKb');
  const minKb = read('minKb');
  if (required.max && maxKb === null && problems.maxKb === undefined) {
    problems.maxKb = { kind: 'required' };
  }
  if (required.min && minKb === null && problems.minKb === undefined) {
    problems.minKb = { kind: 'required' };
  }
  if (problems.maxKb !== undefined || problems.minKb !== undefined) return null;
  if (maxKb === null) {
    return minKb === null
      ? null
      : { minBytes: minBytesForKb(minKb), maxBytes: Number.POSITIVE_INFINITY };
  }
  const range = kbRange(minKb, maxKb);
  if (range.minBytes > range.maxBytes) {
    problems.minKb = { kind: 'minAboveMax', minBytes: range.minBytes, maxBytes: range.maxBytes };
    return null;
  }
  return range;
}

export interface Dimensions {
  /** In pixels; null keeps the picture's own size (or its proportions, with the other side). */
  readonly width: number | null;
  readonly height: number | null;
  readonly dpi: number | null;
}

/** Width and height in pixels and the DPI; problems are written to `problems`. */
export function readDimensions(
  settings: DimensionSettings,
  problems: DimensionProblems,
): Dimensions {
  const dpiRead = readNumberField(DIMENSION_FIELDS.dpi, settings.dpi);
  if (!dpiRead.ok) problems.dpi = dpiRead.problem;
  const dpi = dpiRead.ok ? dpiRead.value : null;
  const side = (field: 'width' | 'height'): number | null => {
    const read = readNumberField(DIMENSION_FIELDS[field], settings[field]);
    if (!read.ok) {
      problems[field] = read.problem;
      return null;
    }
    return read.value === null ? null : toSide(read.value, settings.unit, dpi, problems, field);
  };
  return { width: side('width'), height: side('height'), dpi };
}

function toSide(
  value: number,
  unit: DimensionSettings['unit'],
  dpi: number | null,
  problems: DimensionProblems,
  field: 'width' | 'height',
): number | null {
  if (unit === 'px') {
    if (Number.isInteger(value)) return value;
    problems[field] = { kind: 'range', min: 1, max: IMAGE_OUTPUT_LIMITS.maxSide, whole: true };
    return null;
  }
  if (dpi === null) {
    problems.dpi ??= { kind: 'dpiForUnit' };
    return null;
  }
  const pixels = toPixels(value, unit, dpi);
  if (pixels < 1 || pixels > IMAGE_OUTPUT_LIMITS.maxSide) {
    problems[field] = { kind: 'pixels', pixels, max: IMAGE_OUTPUT_LIMITS.maxSide };
    return null;
  }
  return pixels;
}
