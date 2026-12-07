/**
 * Machine-checked verdict for PDFs (AGENTS.md §6–7): the finished file is opened again from its
 * own bytes and its size and page count are compared with what was asked.
 */
import type { AppError } from '@formtools/shared/errors';
import { mapResult, type Result } from '@formtools/shared/result';
import { isWithinRange, type ByteRange } from '@formtools/shared/units';
import { openPdf } from './open';

export interface PdfRequirements {
  readonly range: ByteRange | null;
  readonly pageCount: number | null;
}

export type PdfCheck =
  | {
      readonly kind: 'bytes';
      readonly ok: boolean;
      readonly expected: ByteRange;
      readonly actual: number;
    }
  | {
      readonly kind: 'pages';
      readonly ok: boolean;
      readonly expected: number;
      readonly actual: number;
    };

export interface PdfVerdict {
  /** Every check passed (true when nothing was required). */
  readonly ok: boolean;
  readonly bytes: number;
  readonly pageCount: number;
  readonly checks: readonly PdfCheck[];
}

export async function checkPdf(
  bytes: Uint8Array,
  requirements: PdfRequirements,
): Promise<Result<PdfVerdict, AppError>> {
  // The file was written by the engine, so no input size limit applies to reading it back.
  const opened = await openPdf(bytes, { maxBytes: Number.POSITIVE_INFINITY });
  return mapResult(opened, (document) => {
    const pageCount = document.getPageCount();
    const checks: PdfCheck[] = [];
    if (requirements.range !== null) {
      checks.push({
        kind: 'bytes',
        ok: isWithinRange(bytes.length, requirements.range),
        expected: requirements.range,
        actual: bytes.length,
      });
    }
    if (requirements.pageCount !== null) {
      checks.push({
        kind: 'pages',
        ok: pageCount === requirements.pageCount,
        expected: requirements.pageCount,
        actual: pageCount,
      });
    }
    return { ok: checks.every((check) => check.ok), bytes: bytes.length, pageCount, checks };
  });
}
