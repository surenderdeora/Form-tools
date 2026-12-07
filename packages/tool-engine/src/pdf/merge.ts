/**
 * Merge PDF (AGENTS.md §5): the pages of every file, in the order given, in one new document that
 * carries none of the files' metadata. Files are read one at a time, so only one of them is open
 * beside the result.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, type Result } from '@formtools/shared/result';
import { tooLarge } from '../core/input';
import { hasSignature, tidy } from './clean';
import { createPdf, guard, openPdf, pdfMaxBytes, savePdf, type PdfTaskOptions } from './open';
import { finishPdf, type PdfResult } from './output';

/** The error for the file at `index`, numbered from 1 as the list on screen shows it. */
function forFile(error: AppError, index: number): AppError {
  return new AppError(error.code, { ...error.details, fileNumber: index + 1 });
}

/** `maxBytes` limits the files together, since all of them are in memory at once. */
export async function mergePdfs(
  files: readonly Uint8Array[],
  options: PdfTaskOptions = {},
): Promise<Result<PdfResult, AppError>> {
  if (files.length < 2 || files.length > PDF_LIMITS.maxMergeFiles) {
    return err(new AppError('INPUT_INVALID'));
  }
  const maxBytes = pdfMaxBytes(options);
  const total = files.reduce((sum, file) => sum + file.length, 0);
  if (total > maxBytes) return err(tooLarge(total, maxBytes));
  const merged = await createPdf();
  let pageCount = 0;
  let signed = false;
  for (const [index, file] of files.entries()) {
    const opened = await openPdf(file, { maxBytes });
    if (!opened.ok) return err(forFile(opened.error, index));
    const source = opened.value;
    signed ||= hasSignature(source);
    const copied = await guard(async () => {
      const pages = await merged.copyPages(source, source.getPageIndices());
      for (const page of pages) merged.addPage(page);
      return pages.length;
    });
    if (!copied.ok) return err(forFile(copied.error, index));
    pageCount += copied.value;
    options.onProgress?.(index + 1, files.length);
  }
  const saved = await guard(async () => {
    tidy(merged, false);
    return savePdf(merged);
  });
  if (!saved.ok) return saved;
  return finishPdf(
    saved.value,
    { range: null, pageCount },
    signed ? ['signature-invalidated'] : [],
  );
}
