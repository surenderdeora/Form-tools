/**
 * Compress PDF to a size (AGENTS.md §7). The lossless re-save comes first (ADR-0058): when it
 * fits, pages keep their text, vectors and links. Otherwise mode B draws every page as a picture
 * and builds the PDF again from JPEGs at the original page sizes, at the finest resolution and
 * quality that fit (ADR-0060). A file under the minimum is padded.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { isValidByteRange, type ByteRange } from '@formtools/shared/units';
import { targetUnreachable } from '../core/target';
import { releaseCanvas } from '../image/canvas';
import { compressPdfLossless } from './lossless';
import type { PdfTaskOptions } from './open';
import type { PdfNotice } from './output';
import type { PdfjsAssets } from './pdfjs';
import {
  encodeMaster,
  finishSized,
  MASTER_DPI,
  MAX_BUILDS,
  progressTo,
  searchPictures,
  type Picture,
  type PictureSearch,
  type SizedPdf,
} from './raster';
import { openForRendering, type RenderablePdf } from './render';

export interface CompressPdfJob {
  readonly range: ByteRange;
}

/** Every page drawn once, as a picture that fills a page of its displayed size. */
async function drawPictures(
  pdf: RenderablePdf,
  step: () => void,
): Promise<Result<Picture[], AppError>> {
  const pictures: Picture[] = [];
  for (let number = 1; number <= pdf.pageCount; number += 1) {
    const rendered = await pdf.render(number, MASTER_DPI);
    if (!rendered.ok) return rendered;
    const { image, dpi, points } = rendered.value;
    const master = await encodeMaster(image.canvas);
    releaseCanvas(image.canvas);
    if (!master.ok) return master;
    pictures.push({ master: master.value, dpi, page: points, rect: { x: 0, y: 0, ...points } });
    step();
  }
  return ok(pictures);
}

/** Draws every page once, closes pdf.js and searches the levels. */
async function rasterize(
  bytes: Uint8Array,
  maxBytes: number,
  toBeat: number,
  assets: PdfjsAssets,
  options: PdfTaskOptions,
): Promise<Result<PictureSearch, AppError>> {
  const opened = await openForRendering(bytes, assets, options);
  if (!opened.ok) return opened;
  const pdf = opened.value;
  const progress = progressTo(pdf.pageCount * (1 + MAX_BUILDS), options.onProgress);
  const pictures = await drawPictures(pdf, progress.step).finally(() => pdf.close());
  if (!pictures.ok) return pictures;
  const searched = await searchPictures(pictures.value, maxBytes, toBeat, progress.step);
  if (searched.ok) progress.end();
  return searched;
}

export async function compressPdf(
  bytes: Uint8Array,
  job: CompressPdfJob,
  assets: PdfjsAssets,
  options: PdfTaskOptions = {},
): Promise<Result<SizedPdf, AppError>> {
  const { range } = job;
  if (!isValidByteRange(range)) return err(new AppError('INPUT_INVALID'));
  const lossless = await compressPdfLossless(bytes, { range: null }, options);
  if (!lossless.ok) return lossless;
  const kept = lossless.value;
  const { pageCount } = kept.verdict;
  if (kept.bytes.length <= range.maxBytes) {
    return finishSized(kept.bytes, range, pageCount, kept.notices, null);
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
  return finishSized(outcome.bytes, range, pageCount, notices, outcome.level);
}
