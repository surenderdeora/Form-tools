/**
 * Changing the DPI without re-encoding (AGENTS.md §7): the density field of a JPEG (JFIF APP0) or
 * PNG (pHYs) is rewritten and metadata removed, while the image data is copied byte for byte. A
 * JPEG keeps its orientation in an Exif header that holds nothing else, so it still displays the
 * same way. Other formats have no density field this engine writes; the tool converts them.
 */
import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ImageKind } from '../core/detect';
import { checkImageInput, unsupportedType } from '../core/input';
import { inspectImage } from './inspect';
import {
  MAX_JFIF_DENSITY,
  setJpegDensity,
  setJpegOrientation,
  stripJpegMetadata,
  type Density,
} from './jpeg';
import type { Orientation } from './orientation';
import { setPngDensity, stripPngMetadata } from './png';

/** Formats whose density field this engine writes. */
export const DENSITY_KINDS = ['jpeg', 'png'] as const satisfies readonly ImageKind[];
export type DensityKind = (typeof DENSITY_KINDS)[number];

export interface DensityChange {
  readonly bytes: Uint8Array;
  readonly kind: DensityKind;
  /** What the original file stated. */
  readonly previous: Density | null;
}

/** Whole numbers from 1 up to the largest density a JFIF header can hold. */
export function isValidDpi(dpi: number): boolean {
  return Number.isInteger(dpi) && dpi >= 1 && dpi <= MAX_JFIF_DENSITY;
}

function isDensityKind(kind: ImageKind): kind is DensityKind {
  return (DENSITY_KINDS as readonly ImageKind[]).includes(kind);
}

export function changeDensity(
  bytes: Uint8Array,
  dpi: number,
  maxBytes: number = FILE_LIMIT_DEFAULTS.imageMaxBytes,
): Result<DensityChange, AppError> {
  if (!isValidDpi(dpi)) return err(new AppError('INPUT_INVALID'));
  const checked = checkImageInput(bytes, maxBytes);
  if (!checked.ok) return checked;
  const kind = checked.value;
  if (!isDensityKind(kind)) return err(unsupportedType(DENSITY_KINDS));
  const original = inspectImage(bytes);
  if (!original.ok) return original;
  const written =
    kind === 'jpeg'
      ? jpegWithDensity(bytes, dpi, original.value.orientation)
      : pngWithDensity(bytes, dpi);
  // Read back: the file must state exactly the number asked for (AGENTS.md §7).
  const check = written === null ? null : inspectImage(written);
  if (
    written === null ||
    !check?.ok ||
    check.value.density?.x !== dpi ||
    check.value.density.y !== dpi
  ) {
    return err(new AppError('FILE_CORRUPT'));
  }
  return ok({ bytes: written, kind, previous: original.value.density });
}

function jpegWithDensity(
  bytes: Uint8Array,
  dpi: number,
  orientation: Orientation,
): Uint8Array | null {
  const stripped = stripJpegMetadata(bytes);
  const upright =
    stripped === null || orientation === 1 ? stripped : setJpegOrientation(stripped, orientation);
  return upright === null ? null : setJpegDensity(upright, dpi);
}

function pngWithDensity(bytes: Uint8Array, dpi: number): Uint8Array | null {
  const stripped = stripPngMetadata(bytes);
  return stripped === null ? null : setPngDensity(stripped, dpi);
}
