/**
 * Page ranges people type ("1-3, 5, 8-10") for splitting PDFs and choosing pages to turn into
 * images. Pages are numbered from 1, as every PDF reader shows them.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';

export interface PageRange {
  /** First page, from 1. */
  readonly from: number;
  /** Last page, inclusive. */
  readonly to: number;
}

/** Whole page numbers, in order, inside a document of `pageCount` pages. */
export function isValidPageRange(range: PageRange, pageCount: number): boolean {
  return (
    Number.isInteger(range.from) &&
    Number.isInteger(range.to) &&
    range.from >= 1 &&
    range.to >= range.from &&
    range.to <= pageCount
  );
}

/** A page number, or two joined by a hyphen or a dash (phones turn "-" into "–" or "—"). */
const ITEM = /^(\d{1,6})(?:\s*[-–—]\s*(\d{1,6}))?$/u;

/**
 * The ranges in `text`, in the order given. Empty items (a trailing comma) are skipped; anything
 * else that is not a valid range of this document is PDF_PAGE_RANGE_INVALID.
 */
export function parsePageRanges(text: string, pageCount: number): Result<PageRange[], AppError> {
  const invalid = err(new AppError('PDF_PAGE_RANGE_INVALID', { pageCount }));
  if (text.length > PDF_LIMITS.maxRangeText) return invalid;
  const ranges: PageRange[] = [];
  for (const item of text.split(',')) {
    const trimmed = item.trim();
    if (trimmed === '') continue;
    const match = ITEM.exec(trimmed);
    if (match === null) return invalid;
    const from = Number(match[1]);
    const range = { from, to: match[2] === undefined ? from : Number(match[2]) };
    if (!isValidPageRange(range, pageCount)) return invalid;
    ranges.push(range);
  }
  return ranges.length === 0 ? invalid : ok(ranges);
}

/** Every page in the ranges, in order, each once. */
export function pagesInRanges(ranges: readonly PageRange[]): number[] {
  const pages = new Set<number>();
  for (const { from, to } of ranges) {
    for (let page = from; page <= to; page += 1) pages.add(page);
  }
  return [...pages];
}

/** One range per page: 1-1, 2-2, … */
export function eachPage(pageCount: number): PageRange[] {
  return Array.from({ length: pageCount }, (_, index) => ({ from: index + 1, to: index + 1 }));
}
