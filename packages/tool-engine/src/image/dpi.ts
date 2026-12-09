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
import { checkImageInput } from '../core/input';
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
import { checkImage, NO_REQUIREMENTS, type ImageVerdict } from './verdict';

/** Formats whose density field this engine writes. */
export const DENSITY_KINDS = ['jpeg', 'png'] as const satisfies readonly ImageKind[];
export type DensityKind = (typeof DENSITY_KINDS)[number];

export interface DensityChange {
  readonly bytes: Uint8Array;
  readonly kind: DensityKind;
  /** What the original file stated. */
  readonly previous: Density | null;
  /** The new file read back: its format, size and the DPI it states. */
  readonly verdict: ImageVerdict;
}

/** Whole numbers from 1 up to the largest density a JFIF header can hold. */
export function isValidDpi(dpi: number): boolean {
  return Number.isInteger(dpi) && dpi >= 1 && dpi <= MAX_JFIF_DENSITY;
}

export function changeDensity(
  bytes: Uint8Array,
  dpi: number,
  maxBytes: number = FILE_LIMIT_DEFAULTS.imageMaxBytes,
): Result<DensityChange, AppError> {
  if (!isValidDpi(dpi)) return err(new AppError('INPUT_INVALID'));
  const checked = checkImageInput(bytes, maxBytes, DENSITY_KINDS);
  if (!checked.ok) return checked;
  const kind = checked.value;
  const original = inspectImage(bytes);
  if (!original.ok) return original;
  const written =
    kind === 'jpeg'
      ? jpegWithDensity(bytes, dpi, original.value.orientation)
      : pngWithDensity(bytes, dpi);
  // Read back: the file must state exactly the number asked for (AGENTS.md §7).
  const verdict =
    written === null ? null : checkImage(written, { ...NO_REQUIREMENTS, formats: [kind], dpi });
  if (written === null || verdict === null || !verdict.ok || !verdict.value.ok) {
    return err(new AppError('FILE_CORRUPT'));
  }
  return ok({ bytes: written, kind, previous: original.value.density, verdict: verdict.value });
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
