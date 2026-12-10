/**
 * Results of the PDF tools (AGENTS.md §6–7, ADR-0068): the PDF to download, named after the tool
 * and its size, with what the engine checked and noticed, and the page ranges people type to
 * split a PDF or to choose the pages to turn into pictures.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import { MIME_TYPES } from '@formtools/tool-engine/core/detect';
import type { PdfNotice, PdfResult } from '@formtools/tool-engine/pdf/output';
import { parsePageRanges, type PageRange } from '@formtools/tool-engine/pdf/pages';
import type { SizedPdf } from '@formtools/tool-engine/pdf/raster';
import type { PdfCheck } from '@formtools/tool-engine/pdf/verdict';
import type { FieldProblem, FieldSpec } from './fields';
import { blobOf, pdfFileName, type FilePart } from './files';
import type { WorkspaceText } from './text';
import { verdictParts } from './verdict';
import { sizeFacts, type ItemView } from './view';

export interface PdfOutput {
  readonly blob: Blob;
  readonly name: string;
  readonly bytes: number;
  readonly pageCount: number;
  readonly checks: readonly PdfCheck[];
  readonly notices: readonly PdfNotice[];
  /** The resolution of pages saved as pictures to reach a size, or null when none were. */
  readonly rasterDpi: number | null;
}

/** The engine's PDF as a Blob (its bytes are not kept twice) and what it checked. */
export function toPdfOutput(
  result: PdfResult | SizedPdf,
  tool: string,
  part?: FilePart,
): PdfOutput {
  const { verdict } = result;
  const raster = 'raster' in result ? result.raster : null;
  return {
    blob: blobOf(result.bytes, MIME_TYPES.pdf),
    name: pdfFileName(tool, verdict.bytes, part),
    bytes: verdict.bytes,
    pageCount: verdict.pageCount,
    checks: verdict.checks,
    notices: result.notices,
    rasterDpi: raster === null ? null : raster.dpi,
  };
}

export function pdfBlobs(output: PdfOutput): readonly Blob[] {
  return [output.blob];
}

/** The size facts of a PDF and its number of pages. */
export function pdfFacts(text: WorkspaceText, bytes: number, pageCount: number): string[] {
  return [...sizeFacts(text, bytes), text.format(text.messages.result.pages, { count: pageCount })];
}

export function pdfNoticeText(text: WorkspaceText, notice: PdfNotice): string {
  return text.messages.notices.pdf[notice];
}

/** One PDF: its size, pages and checks, and whether its pages became pictures. */
export function pdfView(output: PdfOutput, text: WorkspaceText): ItemView {
  const facts = pdfFacts(text, output.bytes, output.pageCount);
  if (output.rasterDpi !== null) {
    facts.push(text.format(text.messages.result.rasterDpi, { dpi: text.number(output.rasterDpi) }));
  }
  return {
    files: [{ blob: output.blob, name: output.name }],
    preview: null,
    facts,
    verdict: verdictParts(output.checks),
    notices: output.notices.map((notice) => pdfNoticeText(text, notice)),
  };
}

/** Page numbers and ranges as typed, such as "1-3, 5"; mirrored in the address. */
export const PAGES_FIELD = {
  kind: 'text',
  param: 'pages',
  maxLength: PDF_LIMITS.maxRangeText,
} as const satisfies FieldSpec;

/**
 * The ranges in a pages field, null when it is empty, or why they cannot be used. Only the
 * document knows its last page, so the engine checks the numbers against it
 * (PDF_PAGE_RANGE_INVALID).
 */
export function readPagesField(
  text: string,
):
  | { readonly ok: true; readonly value: PageRange[] | null }
  | { readonly ok: false; readonly problem: FieldProblem } {
  if (text.length > PAGES_FIELD.maxLength) {
    return { ok: false, problem: { kind: 'tooLong', max: PAGES_FIELD.maxLength } };
  }
  if (text.trim() === '') return { ok: true, value: null };
  const parsed = parsePageRanges(text, Number.MAX_SAFE_INTEGER);
  return parsed.ok
    ? { ok: true, value: parsed.value }
    : { ok: false, problem: { kind: 'pageRanges' } };
}

/**
 * Ranges as people read them: "1–3, 5". Page numbers are written without group separators,
 * which would read as list commas.
 */
export function rangesText(ranges: readonly PageRange[]): string {
  return ranges
    .map(({ from, to }) => (from === to ? String(from) : `${String(from)}–${String(to)}`))
    .join(', ');
}
