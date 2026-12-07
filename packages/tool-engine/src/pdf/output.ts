/**
 * What the PDF tools hand back: the finished file, its machine-checked verdict and what the result
 * card should mention besides the verdict.
 */
import type { AppError } from '@formtools/shared/errors';
import { mapResult, type Result } from '@formtools/shared/result';
import { checkPdf, type PdfRequirements, type PdfVerdict } from './verdict';

export type PdfNotice =
  /** Saving again without losing quality did not make the file smaller. */
  | 'not-smaller'
  /**
   * The original carries a digital signature, which shows as invalid in the new file: a portal
   * that checks signatures needs the original.
   */
  | 'signature-invalidated'
  /**
   * The pages were saved as pictures to reach the size: their text can no longer be selected,
   * searched or copied, and links no longer work.
   */
  | 'rasterized'
  /** Unused bytes were added to reach the minimum size; the pages are unchanged. */
  | 'padded';

export interface PdfResult {
  readonly bytes: Uint8Array;
  readonly verdict: PdfVerdict;
  readonly notices: readonly PdfNotice[];
}

/** Checks a finished file against what was asked and wraps it as a result. */
export async function finishPdf(
  bytes: Uint8Array,
  requirements: PdfRequirements,
  notices: readonly PdfNotice[] = [],
): Promise<Result<PdfResult, AppError>> {
  const verdict = await checkPdf(bytes, requirements);
  return mapResult(verdict, (checked) => ({ bytes, verdict: checked, notices }));
}
