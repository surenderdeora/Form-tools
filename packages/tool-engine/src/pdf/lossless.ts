/**
 * Compress PDF, mode A (AGENTS.md §7): the same pages, fonts and images saved again without
 * metadata, leftovers or uncompressed streams, using object streams. Nothing is re-encoded, so
 * the pages look exactly as before and their text stays selectable.
 */
import { AppError } from '@formtools/shared/errors';
import { err, type Result } from '@formtools/shared/result';
import { isValidByteRange, type ByteRange } from '@formtools/shared/units';
import { documentPdfaPart, hasSignature, tidy } from './clean';
import { guard, openPdf, savePdf, type PdfInputOptions } from './open';
import { finishPdf, type PdfNotice, type PdfResult } from './output';

export interface LosslessJob {
  /** The accepted file size, or null when any size will do. */
  readonly range: ByteRange | null;
}

export async function compressPdfLossless(
  bytes: Uint8Array,
  job: LosslessJob,
  options: PdfInputOptions = {},
): Promise<Result<PdfResult, AppError>> {
  if (job.range !== null && !isValidByteRange(job.range)) {
    return err(new AppError('INPUT_INVALID'));
  }
  const opened = await openPdf(bytes, options);
  if (!opened.ok) return opened;
  const document = opened.value;
  const pageCount = document.getPageCount();
  const part = documentPdfaPart(document);
  const signed = hasSignature(document);
  const saved = await guard(async () => {
    tidy(document, part !== null);
    // PDF/A-1 forbids object streams.
    return savePdf(document, part !== 1);
  });
  if (!saved.ok) return saved;
  const notices: PdfNotice[] = [];
  if (saved.value.length >= bytes.length) notices.push('not-smaller');
  if (signed) notices.push('signature-invalidated');
  return finishPdf(saved.value, { range: job.range, pageCount }, notices);
}
