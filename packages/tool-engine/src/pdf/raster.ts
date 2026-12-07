/**
 * PDFs rebuilt from pictures to fit a size limit (AGENTS.md §7, ADR-0060): pages drawn by pdf.js
 * (Compress PDF, mode B) and the user's images (JPG to PDF). Each picture is kept once as a
 * near-lossless JPEG, its master, and the search rebuilds the file at the finest resolution and
 * quality that fit.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { ByteRange } from '@formtools/shared/units';
import { canvasBlob, releaseCanvas, type EngineCanvas } from '../image/canvas';
import { drawUpright } from '../image/decode';
import { encodeLossy } from '../image/encode';
import type { PdfRect, Size } from '../image/orientation';
import { pixelSize } from './geometry';
import { createPdf, savePdf } from './open';
import { finishPdf, type PdfNotice, type PdfResult } from './output';
import { padPdf } from './pad';

export interface RasterLevel {
  readonly dpi: number;
  /** JPEG quality, 0–1. */
  readonly quality: number;
}

/** Masters are kept at the finest level's resolution, as near-lossless JPEGs. */
export const MASTER_DPI = 200;
export const MASTER_QUALITY = 0.92;

/**
 * The levels, from the smallest file to the largest. Each level is a tenth to a third larger
 * than the one before, so the result lands close under the limit; a binary search over 17
 * levels needs no more builds than one over 10. Below 60 dpi ordinary text stops being readable,
 * so a file that does not fit at 60 dpi is PDF_TARGET_UNREACHABLE instead.
 */
export const RASTER_LEVELS: readonly [RasterLevel, ...RasterLevel[]] = [
  { dpi: 60, quality: 0.3 },
  { dpi: 72, quality: 0.3 },
  { dpi: 72, quality: 0.4 },
  { dpi: 85, quality: 0.4 },
  { dpi: 100, quality: 0.4 },
  { dpi: 100, quality: 0.5 },
  { dpi: 110, quality: 0.55 },
  { dpi: 120, quality: 0.6 },
  { dpi: 130, quality: 0.65 },
  { dpi: 150, quality: 0.65 },
  { dpi: 150, quality: 0.72 },
  { dpi: 150, quality: 0.8 },
  { dpi: 175, quality: 0.75 },
  { dpi: 175, quality: 0.82 },
  { dpi: MASTER_DPI, quality: 0.78 },
  { dpi: MASTER_DPI, quality: 0.85 },
  { dpi: MASTER_DPI, quality: 0.9 },
];

/** Files built at most: the smallest level, the largest, then a binary search between them. */
export const MAX_BUILDS = 2 + Math.ceil(Math.log2(RASTER_LEVELS.length - 1));

/** A picture on a page of its own, kept upright as its master. */
export interface Picture {
  readonly master: Blob;
  /**
   * The master's resolution where it is placed: MASTER_DPI, or lower when the source has fewer
   * pixels or the page is too large for a canvas.
   */
  readonly dpi: number;
  /** Page size in points. */
  readonly page: Size;
  /** Where the picture goes on the page. */
  readonly rect: PdfRect;
}

/** The master JPEG of a drawn picture, or CANVAS_LIMIT when the browser cannot encode it. */
export async function encodeMaster(canvas: EngineCanvas): Promise<Result<Blob, AppError>> {
  const blob = await canvasBlob(canvas, 'image/jpeg', MASTER_QUALITY);
  return blob === null ? err(new AppError('CANVAS_LIMIT')) : ok(blob);
}

export interface Progress {
  /** One unit of work done; never counts past the total. */
  readonly step: () => void;
  /** All done (the search may skip work it planned for). */
  readonly end: () => void;
}

export function progressTo(
  total: number,
  onProgress: ((done: number, total: number) => void) | undefined,
): Progress {
  let done = 0;
  return {
    step: () => {
      done = Math.min(total, done + 1);
      onProgress?.(done, total);
    },
    end: () => {
      done = total;
      onProgress?.(total, total);
    },
  };
}

/** One picture as a JPEG at `level`, made from its master in halving steps (sharper text). */
async function pictureAt(
  picture: Picture,
  level: RasterLevel,
): Promise<Result<Uint8Array, AppError>> {
  // Decoding a JPEG the engine itself made fails only when the device is out of memory.
  const bitmap = await createImageBitmap(picture.master).catch(() => null);
  if (bitmap === null) return err(new AppError('CANVAS_LIMIT'));
  const drawn = drawUpright(bitmap, 1, pixelSize(picture.rect, Math.min(level.dpi, picture.dpi)));
  bitmap.close();
  if (!drawn.ok) return drawn;
  const encoded = await encodeLossy(drawn.value.canvas, 'jpeg', level.quality);
  releaseCanvas(drawn.value.canvas);
  return encoded;
}

/**
 * The document rebuilt from the pictures at `level`; null as soon as the pictures alone pass
 * `limit`, as the file then would too (this also bounds memory).
 */
async function buildAt(
  pictures: readonly Picture[],
  level: RasterLevel,
  limit: number,
  step: () => void,
): Promise<Result<Uint8Array | null, AppError>> {
  const document = await createPdf();
  let total = 0;
  for (const picture of pictures) {
    const jpeg = await pictureAt(picture, level);
    if (!jpeg.ok) return jpeg;
    total += jpeg.value.length;
    if (total > limit) return ok(null);
    const embedded = await document.embedJpg(jpeg.value);
    document.addPage([picture.page.width, picture.page.height]).drawImage(embedded, picture.rect);
    step();
  }
  return ok(await savePdf(document));
}

export type PictureSearch =
  | { readonly kind: 'fit'; readonly level: RasterLevel; readonly bytes: Uint8Array }
  | {
      readonly kind: 'unreachable';
      /** The smallest file's size; infinite when it could not get smaller than `toBeat`. */
      readonly smallest: number;
    };

/**
 * The finest level whose file is at most `maxBytes`. The smallest level comes first (when even
 * it is too large, nothing fits), then the largest, then a binary search between them. File size
 * grows with the level almost everywhere; where it does not, the search still returns a file
 * that fits. Only files that were built and measured are returned.
 */
export async function searchPictures(
  pictures: readonly Picture[],
  maxBytes: number,
  toBeat: number,
  step: () => void,
): Promise<Result<PictureSearch, AppError>> {
  const levelAt = (index: number): RasterLevel => RASTER_LEVELS[index] ?? RASTER_LEVELS[0];
  const fitsAt = async (index: number): Promise<Result<Uint8Array | null, AppError>> => {
    const built = await buildAt(pictures, levelAt(index), maxBytes, step);
    if (!built.ok || built.value === null) return built;
    return ok(built.value.length <= maxBytes ? built.value : null);
  };
  const smallest = await buildAt(pictures, levelAt(0), toBeat, step);
  if (!smallest.ok) return smallest;
  if (smallest.value === null || smallest.value.length > maxBytes) {
    return ok({
      kind: 'unreachable',
      smallest: smallest.value?.length ?? Number.POSITIVE_INFINITY,
    });
  }
  const top = RASTER_LEVELS.length - 1;
  const largest = await fitsAt(top);
  if (!largest.ok) return largest;
  if (largest.value !== null) return ok({ kind: 'fit', level: levelAt(top), bytes: largest.value });
  let best = { index: 0, bytes: smallest.value };
  let above = top;
  while (above - best.index > 1) {
    const middle = Math.floor((best.index + above) / 2);
    const probe = await fitsAt(middle);
    if (!probe.ok) return probe;
    if (probe.value === null) above = middle;
    else best = { index: middle, bytes: probe.value };
  }
  return ok({ kind: 'fit', level: levelAt(best.index), bytes: best.bytes });
}

export interface SizedPdf extends PdfResult {
  /** The level the pictures were saved at, or null when the file was kept without a search. */
  readonly raster: RasterLevel | null;
}

/** Pads a file under the minimum, then checks it against the range and the page count. */
export async function finishSized(
  bytes: Uint8Array,
  range: ByteRange | null,
  pageCount: number,
  notices: readonly PdfNotice[],
  raster: RasterLevel | null,
): Promise<Result<SizedPdf, AppError>> {
  const padded =
    range !== null && bytes.length < range.minBytes ? await padPdf(bytes, range) : null;
  const finished = await finishPdf(
    padded ?? bytes,
    { range, pageCount },
    padded === null ? notices : [...notices, 'padded'],
  );
  if (!finished.ok) return finished;
  return ok({ ...finished.value, raster });
}
