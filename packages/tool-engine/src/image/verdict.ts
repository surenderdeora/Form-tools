/**
 * Machine-checked verdict (AGENTS.md §6–7): a finished file is read back from its own bytes and
 * compared with what the portal asks for, so "Meets 20–50 KB · 200×230 px" is never a guess.
 * The image size checker uses the same checks on files people already have.
 */
import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import type { AppError } from '@formtools/shared/errors';
import { mapResult, type Result } from '@formtools/shared/result';
import type { PresetSpec } from '@formtools/shared/schemas/presets';
import {
  byteRangeForKb,
  isWithinRange,
  minBytesForKb,
  toPixels,
  type ByteRange,
} from '@formtools/shared/units';
import { IMAGE_KINDS, type ImageKind } from '../core/detect';
import { checkImageInput } from '../core/input';
import { inspectImage, type ImageInfo } from './inspect';
import type { Density } from './jpeg';

export interface ImageRequirements {
  /** Accepted formats; null accepts every image format, and an empty list accepts none. */
  readonly formats: readonly ImageKind[] | null;
  readonly range: ByteRange | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly dpi: number | null;
}

export const NO_REQUIREMENTS: ImageRequirements = {
  formats: null,
  range: null,
  width: null,
  height: null,
  dpi: null,
};

export type ImageCheck =
  | {
      readonly kind: 'format';
      readonly ok: boolean;
      readonly expected: readonly ImageKind[];
      readonly actual: ImageKind;
    }
  | {
      readonly kind: 'bytes';
      readonly ok: boolean;
      readonly expected: ByteRange;
      readonly actual: number;
    }
  | {
      readonly kind: 'width' | 'height';
      readonly ok: boolean;
      readonly expected: number;
      readonly actual: number;
    }
  | {
      readonly kind: 'dpi';
      readonly ok: boolean;
      readonly expected: number;
      readonly actual: Density | null;
    };

export interface ImageVerdict {
  /** Every check passed (true when nothing was required). */
  readonly ok: boolean;
  readonly info: ImageInfo;
  readonly checks: readonly ImageCheck[];
}

export function checkImage(
  bytes: Uint8Array,
  requirements: ImageRequirements,
): Result<ImageVerdict, AppError> {
  return mapResult(inspectImage(bytes), (info) => {
    const checks: ImageCheck[] = [];
    const { formats, range, width, height, dpi } = requirements;
    if (formats !== null) {
      checks.push({
        kind: 'format',
        ok: formats.includes(info.kind),
        expected: formats,
        actual: info.kind,
      });
    }
    if (range !== null) {
      checks.push({
        kind: 'bytes',
        ok: isWithinRange(info.bytes, range),
        expected: range,
        actual: info.bytes,
      });
    }
    if (width !== null) {
      checks.push({ kind: 'width', ok: info.width === width, expected: width, actual: info.width });
    }
    if (height !== null) {
      checks.push({
        kind: 'height',
        ok: info.height === height,
        expected: height,
        actual: info.height,
      });
    }
    if (dpi !== null) {
      checks.push({
        kind: 'dpi',
        ok: info.density?.x === dpi && info.density.y === dpi,
        expected: dpi,
        actual: info.density,
      });
    }
    return { ok: checks.every((check) => check.ok), info, checks };
  });
}

/**
 * The image size checker's check of a file people already have: any image format the engine
 * reads (HEIC and AVIF from their headers, without decoding), up to the size limit of images.
 */
export function checkImageFile(
  bytes: Uint8Array,
  requirements: ImageRequirements,
  maxBytes: number = FILE_LIMIT_DEFAULTS.imageMaxBytes,
): Result<ImageVerdict, AppError> {
  const checked = checkImageInput(bytes, maxBytes, IMAGE_KINDS);
  return checked.ok ? checkImage(bytes, requirements) : checked;
}

const IMAGE_FORMATS: ReadonlySet<string> = new Set<ImageKind>(['jpeg', 'png']);

/**
 * What a preset's photo or signature spec asks of an image file. A spec that accepts only PDF
 * accepts no image format. Sizes given in millimetres count only together with a DPI, which
 * turns them into pixels; pixel sizes win when both are given.
 */
export function requirementsFromSpec(spec: PresetSpec): ImageRequirements {
  const formats = spec.formats.filter((format): format is 'jpeg' | 'png' =>
    IMAGE_FORMATS.has(format),
  );
  const range =
    spec.maxKb !== null
      ? byteRangeForKb(spec.minKb ?? undefined, spec.maxKb)
      : spec.minKb !== null
        ? { minBytes: minBytesForKb(spec.minKb), maxBytes: Number.POSITIVE_INFINITY }
        : null;
  const fromMm = (mm: number | null): number | null =>
    mm === null || spec.dpi === null ? null : toPixels(mm, 'mm', spec.dpi);
  return {
    formats,
    range,
    width: spec.widthPx ?? fromMm(spec.widthMm),
    height: spec.heightPx ?? fromMm(spec.heightMm),
    dpi: spec.dpi,
  };
}
