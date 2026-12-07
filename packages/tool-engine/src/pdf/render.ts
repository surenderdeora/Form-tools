/**
 * Drawing PDF pages on canvases with pdf.js (AGENTS.md §7), one page at a time so that memory
 * stays bounded. Pages are drawn as they print, with form fields filled in, on white.
 */
import { CANVAS_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { checkPdfInput } from '../core/input';
import { createCanvas, releaseCanvas, type CanvasPair } from '../image/canvas';
import type { Size } from '../image/orientation';
import { pdfMaxBytes, type PdfInputOptions } from './open';
import {
  CanvasLimitError,
  loadPdfjs,
  openParameters,
  type PdfjsAssets,
  type PdfjsModule,
} from './pdfjs';

/** PDF user space has 72 units per inch. */
export const POINTS_PER_INCH = 72;

/** Pixels of a page of `points` drawn at `dpi`, at least one in each direction. */
export function pixelSize(points: Size, dpi: number): Size {
  const scale = dpi / POINTS_PER_INCH;
  return {
    width: Math.max(1, Math.round(points.width * scale)),
    height: Math.max(1, Math.round(points.height * scale)),
  };
}

function fits(size: Size): boolean {
  return (
    Math.max(size.width, size.height) <= CANVAS_LIMITS.workingMaxSide &&
    size.width * size.height <= CANVAS_LIMITS.maxPixels
  );
}

/**
 * The highest whole resolution up to `dpi` at which the page fits the working canvas size (4096 px
 * on the longest side, 16.7 million pixels), as every image tool does (ADR-0055).
 */
export function fittingDpi(points: Size, dpi: number): number {
  if (fits(pixelSize(points, dpi))) return dpi;
  const longest = Math.max(points.width, points.height);
  const bySide = (CANVAS_LIMITS.workingMaxSide * POINTS_PER_INCH) / longest;
  const byArea =
    Math.sqrt(CANVAS_LIMITS.maxPixels / (points.width * points.height)) * POINTS_PER_INCH;
  let fitted = Math.max(1, Math.floor(Math.min(dpi, bySide, byArea)));
  while (fitted > 1 && !fits(pixelSize(points, fitted))) fitted -= 1;
  // Pixel sizes are rounded, so the estimate can also be too low by one.
  while (fitted + 1 < dpi && fits(pixelSize(points, fitted + 1))) fitted += 1;
  return fitted;
}

export interface RenderedPage {
  /** The drawn page; the caller releases its canvas. */
  readonly image: CanvasPair;
  /** The resolution it was drawn at: the one asked for, or lower when the page is too large. */
  readonly dpi: number;
  /** The page as displayed, in points (its /Rotate applied). */
  readonly points: Size;
}

export interface RenderablePdf {
  readonly pageCount: number;
  /** Draws page `number` (from 1) at up to `dpi`. */
  render(number: number, dpi: number): Promise<Result<RenderedPage, AppError>>;
  /** Frees the document; it cannot render afterwards. */
  close(): Promise<void>;
}

function isPasswordError(error: unknown): boolean {
  return error instanceof Error && error.name === 'PasswordException';
}

/** Whether pdf.js decrypted the file, which ADR-0058 refuses even without a password. */
async function isEncrypted(pdf: PDFDocumentProxy): Promise<boolean> {
  const { info } = await pdf.getMetadata();
  const filter: unknown = Reflect.get(info, 'EncryptFilterName');
  return filter !== null && filter !== undefined;
}

async function renderPage(
  pdfjs: PdfjsModule,
  pdf: PDFDocumentProxy,
  number: number,
  dpi: number,
): Promise<Result<RenderedPage, AppError>> {
  if (!Number.isInteger(number) || number < 1 || number > pdf.numPages) {
    return err(new AppError('PDF_PAGE_RANGE_INVALID', { pageCount: pdf.numPages }));
  }
  let page: Awaited<ReturnType<typeof pdf.getPage>>;
  try {
    page = await pdf.getPage(number);
  } catch {
    return err(new AppError('PDF_CORRUPT'));
  }
  try {
    const displayed = page.getViewport({ scale: 1 });
    const points = { width: displayed.width, height: displayed.height };
    const drawnAt = fittingDpi(points, dpi);
    const size = pixelSize(points, drawnAt);
    const created = createCanvas(size);
    if (!created.ok) return created;
    const image = created.value;
    const parameters: Parameters<typeof page.render>[0] = {
      canvas: null,
      viewport: page.getViewport({ scale: drawnAt / POINTS_PER_INCH }),
      intent: 'print',
      annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE,
    };
    // pdf.js draws on any 2D context (its renderer worker uses OffscreenCanvas); the typings name
    // only the DOM one.
    Reflect.set(parameters, 'canvasContext', image.context);
    try {
      await page.render(parameters).promise;
    } catch (error) {
      releaseCanvas(image.canvas);
      return err(new AppError(error instanceof CanvasLimitError ? 'CANVAS_LIMIT' : 'PDF_CORRUPT'));
    }
    return ok({ image, dpi: drawnAt, points });
  } finally {
    page.cleanup();
  }
}

/**
 * Opens `bytes` for drawing. Files are checked by magic bytes and size first; encrypted files are
 * PDF_ENCRYPTED, files pdf.js cannot read or without pages PDF_CORRUPT.
 */
export async function openForRendering(
  bytes: Uint8Array,
  assets: PdfjsAssets,
  options: PdfInputOptions = {},
): Promise<Result<RenderablePdf, AppError>> {
  const checked = checkPdfInput(bytes, pdfMaxBytes(options));
  if (!checked.ok) return checked;
  const loaded = await loadPdfjs();
  if (!loaded.ok) return loaded;
  const pdfjs = loaded.value;
  const task = pdfjs.getDocument(openParameters(pdfjs, bytes, assets));
  let pdf: PDFDocumentProxy;
  let encrypted: boolean;
  try {
    pdf = await task.promise;
    encrypted = await isEncrypted(pdf);
  } catch (error) {
    await task.destroy();
    return err(new AppError(isPasswordError(error) ? 'PDF_ENCRYPTED' : 'PDF_CORRUPT'));
  }
  if (encrypted || pdf.numPages < 1) {
    await task.destroy();
    return err(new AppError(encrypted ? 'PDF_ENCRYPTED' : 'PDF_CORRUPT'));
  }
  return ok({
    pageCount: pdf.numPages,
    render: (number, dpi) => renderPage(pdfjs, pdf, number, dpi),
    close: () => task.destroy(),
  });
}
