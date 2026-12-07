/**
 * Split PDF (AGENTS.md §5): every page as its own file, every range as its own file, or the pages
 * of several ranges extracted into one file. Parts carry none of the original's metadata.
 */
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';
import { hasSignature, tidy } from './clean';
import { createPdf, guard, openPdf, savePdf, type PdfTaskOptions } from './open';
import { finishPdf, type PdfNotice, type PdfResult } from './output';
import { eachPage, isValidPageRange, pagesInRanges, type PageRange } from './pages';

export type SplitPlan =
  /** Every page becomes its own file. */
  | { readonly kind: 'each-page' }
  /** Every range becomes its own file. */
  | { readonly kind: 'ranges'; readonly ranges: readonly PageRange[] }
  /** One file with the pages of all the ranges, in the order given, each page once. */
  | { readonly kind: 'extract'; readonly ranges: readonly PageRange[] };

export interface PdfPart extends PdfResult {
  /** The original pages this part holds. */
  readonly ranges: readonly PageRange[];
}

/** The ranges of each part, or null when a range does not fit the document. */
function partRanges(plan: SplitPlan, pageCount: number): (readonly PageRange[])[] | null {
  if (plan.kind === 'each-page') return eachPage(pageCount).map((range) => [range]);
  const valid =
    plan.ranges.length > 0 && plan.ranges.every((range) => isValidPageRange(range, pageCount));
  if (!valid) return null;
  return plan.kind === 'ranges' ? plan.ranges.map((range) => [range]) : [plan.ranges];
}

export async function splitPdf(
  bytes: Uint8Array,
  plan: SplitPlan,
  options: PdfTaskOptions = {},
): Promise<Result<PdfPart[], AppError>> {
  const opened = await openPdf(bytes, options);
  if (!opened.ok) return opened;
  const source = opened.value;
  const pageCount = source.getPageCount();
  const groups = partRanges(plan, pageCount);
  if (groups === null) return err(new AppError('PDF_PAGE_RANGE_INVALID', { pageCount }));
  const notices: PdfNotice[] = hasSignature(source) ? ['signature-invalidated'] : [];
  const parts: PdfPart[] = [];
  for (const [index, ranges] of groups.entries()) {
    const pages = pagesInRanges(ranges);
    const saved = await guard(async () => {
      const part = await createPdf();
      const copied = await part.copyPages(
        source,
        pages.map((page) => page - 1),
      );
      for (const page of copied) part.addPage(page);
      tidy(part, false);
      return savePdf(part);
    });
    if (!saved.ok) return saved;
    const finished = await finishPdf(
      saved.value,
      { range: null, pageCount: pages.length },
      notices,
    );
    if (!finished.ok) return finished;
    parts.push({ ...finished.value, ranges });
    options.onProgress?.(index + 1, groups.length);
  }
  return ok(parts);
}
