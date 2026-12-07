/**
 * PDF to JPG (AGENTS.md §5): chosen pages drawn at a resolution and saved as JPEG files that state
 * that resolution, one page at a time. Each file is read back for its verdict.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { releaseCanvas } from '../image/canvas';
import { encodeLossy, finishImage } from '../image/encode';
import type { Size } from '../image/orientation';
import { checkImage, type ImageVerdict } from '../image/verdict';
import type { PdfTaskOptions } from './open';
import { eachPage, isValidPageRange, pagesInRanges, type PageRange } from './pages';
import type { PdfjsAssets } from './pdfjs';
import { openForRendering, type RenderablePdf } from './render';

export interface PdfToImagesJob {
  /** The pages to convert, or null for every page. */
  readonly ranges: readonly PageRange[] | null;
  /** Whole dots per inch within PDF_LIMITS; pages too large for a canvas are drawn lower. */
  readonly dpi: number;
  /** JPEG quality, 0–1. */
  readonly quality: number;
}

export type PageImageNotice =
  /** The page is too large to draw at the resolution asked for; `dpi` says what it got. */
  'resolution-reduced';

export interface PageImage {
  /** The page number in the PDF, from 1. */
  readonly page: number;
  readonly bytes: Uint8Array;
  readonly size: Size;
  /** The resolution the page was drawn at, which the file states. */
  readonly dpi: number;
  readonly verdict: ImageVerdict;
  readonly notices: readonly PageImageNotice[];
}

function isValidJob(job: PdfToImagesJob): boolean {
  return (
    Number.isInteger(job.dpi) &&
    job.dpi >= PDF_LIMITS.minRenderDpi &&
    job.dpi <= PDF_LIMITS.maxRenderDpi &&
    Number.isFinite(job.quality) &&
    job.quality >= 0 &&
    job.quality <= 1
  );
}

async function convertPage(
  pdf: RenderablePdf,
  page: number,
  job: PdfToImagesJob,
): Promise<Result<PageImage, AppError>> {
  const rendered = await pdf.render(page, job.dpi);
  if (!rendered.ok) return rendered;
  const { image, dpi } = rendered.value;
  const size = { width: image.canvas.width, height: image.canvas.height };
  const encoded = await encodeLossy(image.canvas, 'jpeg', job.quality);
  releaseCanvas(image.canvas);
  if (!encoded.ok) return encoded;
  const bytes = finishImage(encoded.value, 'jpeg', dpi);
  if (bytes === null) return err(new AppError('PROCESSING_FAILED'));
  const verdict = checkImage(bytes, { formats: ['jpeg'], range: null, ...size, dpi });
  if (!verdict.ok) return verdict;
  const notices: PageImageNotice[] = dpi < job.dpi ? ['resolution-reduced'] : [];
  return ok({ page, bytes, size, dpi, verdict: verdict.value, notices });
}

export async function pdfToImages(
  bytes: Uint8Array,
  job: PdfToImagesJob,
  assets: PdfjsAssets,
  options: PdfTaskOptions = {},
): Promise<Result<PageImage[], AppError>> {
  if (!isValidJob(job)) return err(new AppError('INPUT_INVALID'));
  const opened = await openForRendering(bytes, assets, options);
  if (!opened.ok) return opened;
  const pdf = opened.value;
  try {
    const { pageCount } = pdf;
    const ranges = job.ranges ?? eachPage(pageCount);
    if (ranges.length === 0 || !ranges.every((range) => isValidPageRange(range, pageCount))) {
      return err(new AppError('PDF_PAGE_RANGE_INVALID', { pageCount }));
    }
    const pages = pagesInRanges(ranges);
    const images: PageImage[] = [];
    for (const [index, page] of pages.entries()) {
      const converted = await convertPage(pdf, page, job);
      if (!converted.ok) return converted;
      images.push(converted.value);
      options.onProgress?.(index + 1, pages.length);
    }
    return ok(images);
  } finally {
    await pdf.close();
  }
}
