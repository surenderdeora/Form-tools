/**
 * Opening and saving PDFs with pdf-lib (AGENTS.md §7). Files are checked by magic bytes and size
 * first; encrypted files are refused (PDF_ENCRYPTED, the engine never decrypts anything) and
 * files pdf-lib cannot read, or that have no pages, are PDF_CORRUPT.
 */
import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { PDFDocument } from 'pdf-lib';
import { checkPdfInput } from '../core/input';

export interface PdfInputOptions {
  /** Largest accepted file: 100 MB on desktops and 50 MB on phones by default (Settings). */
  readonly maxBytes?: number;
}

export interface PdfTaskOptions extends PdfInputOptions {
  /** Called after each file, part or page with how many of how many are done. */
  readonly onProgress?: (done: number, total: number) => void;
}

/**
 * pdf-lib pauses for a tick after this many objects so that a page running it on the main thread
 * stays responsive. Its default of 100 adds seconds of waiting to large files.
 */
const OBJECTS_PER_TICK = 1500;

export function pdfMaxBytes(options: PdfInputOptions): number {
  return options.maxBytes ?? FILE_LIMIT_DEFAULTS.pdfMaxBytesDesktop;
}

export async function openPdf(
  bytes: Uint8Array,
  options: PdfInputOptions = {},
): Promise<Result<PDFDocument, AppError>> {
  const checked = checkPdfInput(bytes, pdfMaxBytes(options));
  if (!checked.ok) return checked;
  try {
    // updateMetadata: false keeps pdf-lib from writing its own producer and dates.
    const document = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      parseSpeed: OBJECTS_PER_TICK,
    });
    if (document.isEncrypted) return err(new AppError('PDF_ENCRYPTED'));
    return document.getPageCount() > 0 ? ok(document) : err(new AppError('PDF_CORRUPT'));
  } catch {
    return err(new AppError('PDF_CORRUPT'));
  }
}

/**
 * Runs pdf-lib work on a document read from someone's file. pdf-lib reads damaged files leniently
 * and may only fail later, when it copies or writes them, so a throw here means PDF_CORRUPT.
 */
export async function guard<T>(work: () => Promise<T>): Promise<Result<T, AppError>> {
  try {
    return ok(await work());
  } catch (cause) {
    return err(new AppError('PDF_CORRUPT', undefined, { cause }));
  }
}

/** A new, empty document that carries no producer, creator or dates. */
export function createPdf(): Promise<PDFDocument> {
  return PDFDocument.create({ updateMetadata: false });
}

/**
 * Serializes a document. Object streams pack the dictionaries and the cross-reference table into
 * compressed streams; PDF/A-1 forbids them, so such files are written without. pdf-lib always
 * writes a PDF 1.7 header, which allows them. Form field appearances are left exactly as they are.
 */
export function savePdf(document: PDFDocument, objectStreams = true): Promise<Uint8Array> {
  return document.save({
    useObjectStreams: objectStreams,
    addDefaultPage: false,
    updateFieldAppearances: false,
    objectsPerTick: OBJECTS_PER_TICK,
  });
}
