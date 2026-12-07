/**
 * Compress PDF to a size (AGENTS.md §7). The lossless re-save comes first (ADR-0058): when it
 * fits, pages keep their text, vectors and links. Otherwise mode B draws every page as a picture
 * and builds the PDF again from JPEGs at the original page sizes, at the highest resolution and
 * quality that fit. A file under the minimum is padded.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { isValidByteRange, type ByteRange } from '@formtools/shared/units';
import { targetUnreachable } from '../core/target';
import { canvasBlob, releaseCanvas } from '../image/canvas';
import { drawUpright } from '../image/decode';
import { encodeLossy } from '../image/encode';
import type { Size } from '../image/orientation';
import { compressPdfLossless } from './lossless';
import { createPdf, savePdf, type PdfTaskOptions } from './open';
import { finishPdf, type PdfNotice, type PdfResult } from './output';
import { padPdf } from './pad';
import type { PdfjsAssets } from './pdfjs';
import { openForRendering, pixelSize, type RenderablePdf } from './render';

export interface RasterLevel {
  readonly dpi: number;
  /** JPEG quality, 0–1. */
  readonly quality: number;
}

/**
 * Each page is drawn once, at the finest level's resolution, and kept as a near-lossless JPEG
 * (its master); every level is made from the masters, so pdf.js draws each page only once.
 */
const MASTER_DPI = 200;
const MASTER_QUALITY = 0.92;

/**
 * What mode B tries, from the smallest file to the largest. Each level is a tenth to a third
 * larger than the one before, so the result lands close under the limit; a binary search over 17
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
const MAX_BUILDS = 2 + Math.ceil(Math.log2(RASTER_LEVELS.length - 1));

export interface CompressPdfJob {
  readonly range: ByteRange;
}

export interface CompressedPdf extends PdfResult {
  /** The level the pages were saved at as pictures, or null when the lossless re-save fit. */
  readonly raster: RasterLevel | null;
}

interface Master {
  readonly image: Blob;
  /** The page as displayed, in points. */
  readonly points: Size;
  /** The resolution the master was drawn at (lower for pages too large for a canvas). */
  readonly dpi: number;
}

type Step = () => void;

async function drawMasters(pdf: RenderablePdf, step: Step): Promise<Result<Master[], AppError>> {
  const masters: Master[] = [];
  for (let number = 1; number <= pdf.pageCount; number += 1) {
    const rendered = await pdf.render(number, MASTER_DPI);
    if (!rendered.ok) return rendered;
    const { image, dpi, points } = rendered.value;
    const blob = await canvasBlob(image.canvas, 'image/jpeg', MASTER_QUALITY);
    releaseCanvas(image.canvas);
    if (blob === null) return err(new AppError('CANVAS_LIMIT'));
    masters.push({ image: blob, points, dpi });
    step();
  }
  return ok(masters);
}

/** One page as a JPEG at `level`, made from its master in halving steps (sharper text). */
async function pictureAt(
  master: Master,
  level: RasterLevel,
): Promise<Result<Uint8Array, AppError>> {
  // Decoding a JPEG the engine itself made fails only when the device is out of memory.
  const bitmap = await createImageBitmap(master.image).catch(() => null);
  if (bitmap === null) return err(new AppError('CANVAS_LIMIT'));
  const drawn = drawUpright(bitmap, 1, pixelSize(master.points, Math.min(level.dpi, master.dpi)));
  bitmap.close();
  if (!drawn.ok) return drawn;
  const encoded = await encodeLossy(drawn.value.canvas, 'jpeg', level.quality);
  releaseCanvas(drawn.value.canvas);
  return encoded;
}

/**
 * The document rebuilt with every page as one picture at `level`, at its original size; null as
 * soon as the pictures alone pass `limit`, as the file then would too (this also bounds memory).
 */
async function buildAt(
  masters: readonly Master[],
  level: RasterLevel,
  limit: number,
  step: Step,
): Promise<Result<Uint8Array | null, AppError>> {
  const document = await createPdf();
  let pictures = 0;
  for (const master of masters) {
    const picture = await pictureAt(master, level);
    if (!picture.ok) return picture;
    pictures += picture.value.length;
    if (pictures > limit) return ok(null);
    const { width, height } = master.points;
    const embedded = await document.embedJpg(picture.value);
    document.addPage([width, height]).drawImage(embedded, { x: 0, y: 0, width, height });
    step();
  }
  return ok(await savePdf(document));
}

type Search =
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
async function searchLevels(
  masters: readonly Master[],
  maxBytes: number,
  toBeat: number,
  step: Step,
): Promise<Result<Search, AppError>> {
  const levelAt = (index: number): RasterLevel => RASTER_LEVELS[index] ?? RASTER_LEVELS[0];
  const fitsAt = async (index: number): Promise<Result<Uint8Array | null, AppError>> => {
    const built = await buildAt(masters, levelAt(index), maxBytes, step);
    if (!built.ok || built.value === null) return built;
    return ok(built.value.length <= maxBytes ? built.value : null);
  };
  const smallest = await buildAt(masters, levelAt(0), toBeat, step);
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

/** Draws every page once, closes pdf.js and searches the levels. */
async function rasterize(
  bytes: Uint8Array,
  maxBytes: number,
  toBeat: number,
  assets: PdfjsAssets,
  options: PdfTaskOptions,
): Promise<Result<Search, AppError>> {
  const opened = await openForRendering(bytes, assets, options);
  if (!opened.ok) return opened;
  const pdf = opened.value;
  const total = pdf.pageCount * (1 + MAX_BUILDS);
  let done = 0;
  const step = (): void => {
    done = Math.min(total, done + 1);
    options.onProgress?.(done, total);
  };
  const masters = await drawMasters(pdf, step).finally(() => pdf.close());
  if (!masters.ok) return masters;
  const searched = await searchLevels(masters.value, maxBytes, toBeat, step);
  if (searched.ok) options.onProgress?.(total, total);
  return searched;
}

/** Pads a file under the minimum, then checks it against the range and the page count. */
async function finish(
  bytes: Uint8Array,
  range: ByteRange,
  pageCount: number,
  notices: readonly PdfNotice[],
  raster: RasterLevel | null,
): Promise<Result<CompressedPdf, AppError>> {
  const padded = bytes.length < range.minBytes ? await padPdf(bytes, range) : null;
  const finished = await finishPdf(
    padded ?? bytes,
    { range, pageCount },
    padded === null ? notices : [...notices, 'padded'],
  );
  if (!finished.ok) return finished;
  return ok({ ...finished.value, raster });
}

export async function compressPdf(
  bytes: Uint8Array,
  job: CompressPdfJob,
  assets: PdfjsAssets,
  options: PdfTaskOptions = {},
): Promise<Result<CompressedPdf, AppError>> {
  const { range } = job;
  if (!isValidByteRange(range)) return err(new AppError('INPUT_INVALID'));
  const lossless = await compressPdfLossless(bytes, { range: null }, options);
  if (!lossless.ok) return lossless;
  const kept = lossless.value;
  const { pageCount } = kept.verdict;
  if (kept.bytes.length <= range.maxBytes) {
    return finish(kept.bytes, range, pageCount, kept.notices, null);
  }
  const searched = await rasterize(bytes, range.maxBytes, kept.bytes.length, assets, options);
  if (!searched.ok) return searched;
  const outcome = searched.value;
  if (outcome.kind === 'unreachable') {
    const smallest = Math.min(outcome.smallest, kept.bytes.length);
    return err(targetUnreachable('PDF_TARGET_UNREACHABLE', range.maxBytes, smallest));
  }
  const notices: PdfNotice[] = ['rasterized'];
  if (kept.notices.includes('signature-invalidated')) notices.push('signature-invalidated');
  return finish(outcome.bytes, range, pageCount, notices, outcome.level);
}
