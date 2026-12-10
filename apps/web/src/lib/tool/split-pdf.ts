/**
 * Split PDF (AGENTS.md §5, ADR-0068): each range typed becomes a PDF, each page becomes one, or
 * the pages typed are kept together in one PDF. A part of one page is named after its page; a
 * longer part after its number, with its pages beside it.
 */
import { PDF_SPLIT_MODES, type ToolDefaults } from '@formtools/shared/tools';
import type { PageRange } from '@formtools/tool-engine/pdf/pages';
import type { PdfPart, SplitPlan } from '@formtools/tool-engine/pdf/split';
import type { FieldProblems, FieldSpecs, FieldValues } from './fields';
import type { FilePart } from './files';
import {
  pdfFacts,
  pdfNoticeText,
  PAGES_FIELD,
  rangesText,
  readPagesField,
  toPdfOutput,
  type PdfOutput,
} from './pdf-output';
import type { WorkspaceText } from './text';
import { kbFact, type ItemView } from './view';

export type SplitPdfDefaults = Extract<ToolDefaults, { readonly engine: 'pdf-split' }>;

export const SPLIT_PDF_FIELDS = {
  mode: { kind: 'choice', param: 'mode', options: PDF_SPLIT_MODES },
  pages: PAGES_FIELD,
} as const satisfies FieldSpecs;

export type SplitPdfSettings = FieldValues<typeof SPLIT_PDF_FIELDS>;
export type SplitPdfProblems = FieldProblems<typeof SPLIT_PDF_FIELDS>;

export function splitPdfDefaults(defaults: SplitPdfDefaults): SplitPdfSettings {
  return { mode: defaults.mode, pages: '' };
}

export type SplitPdfPlan =
  | { readonly ok: true; readonly plan: SplitPlan }
  | { readonly ok: false; readonly problems: SplitPdfProblems };

/** Every page needs nothing more; ranges and kept pages need the pages typed. */
export function planSplitPdf(settings: SplitPdfSettings): SplitPdfPlan {
  const { mode } = settings;
  if (mode === 'each-page') return { ok: true, plan: { kind: 'each-page' } };
  const pages = readPagesField(settings.pages);
  if (!pages.ok) return { ok: false, problems: { pages: pages.problem } };
  if (pages.value === null) return { ok: false, problems: { pages: { kind: 'pageRanges' } } };
  return { ok: true, plan: { kind: mode, ranges: pages.value } };
}

export interface SplitPartOutput extends PdfOutput {
  /** The original pages the part holds. */
  readonly ranges: readonly PageRange[];
}

export interface SplitOutput {
  readonly parts: readonly SplitPartOutput[];
}

/** A part of one page is that page; any other is a numbered part. */
function filePart(ranges: readonly PageRange[], index: number): FilePart {
  const [only] = ranges;
  return ranges.length === 1 && only !== undefined && only.from === only.to
    ? { kind: 'page', number: only.from }
    : { kind: 'part', number: index + 1 };
}

export function toSplitOutput(parts: readonly PdfPart[], tool: string): SplitOutput {
  return {
    parts: parts.map((part, index) => {
      // A single file (the pages kept) is named like any other result.
      const numbered = parts.length === 1 ? undefined : filePart(part.ranges, index);
      return { ...toPdfOutput(part, tool, numbered), ranges: part.ranges };
    }),
  };
}

export function splitBlobs(output: SplitOutput): readonly Blob[] {
  return output.parts.map((part) => part.blob);
}

function partLabel(text: WorkspaceText, part: SplitPartOutput, index: number): string {
  const { result } = text.messages;
  const named = filePart(part.ranges, index);
  return named.kind === 'page'
    ? text.format(result.pageFile, { page: String(named.number) })
    : text.format(result.partFile, { part: String(named.number) });
}

/**
 * One PDF is shown like any result; several are listed, each with its pages and size. The
 * signature notice is the same for every part, so it shows once.
 */
export function splitView(output: SplitOutput, text: WorkspaceText): ItemView {
  const { result, queue } = text.messages;
  const { parts } = output;
  const [only] = parts;
  const notices = [...new Set(parts.flatMap((part) => part.notices))].map((notice) =>
    pdfNoticeText(text, notice),
  );
  if (parts.length === 1 && only !== undefined) {
    return {
      files: [{ blob: only.blob, name: only.name }],
      preview: null,
      facts: [
        ...pdfFacts(text, only.bytes, only.pageCount),
        text.format(result.partPages, { pages: rangesText(only.ranges) }),
      ],
      verdict: [],
      notices,
    };
  }
  const total = parts.reduce((sum, part) => sum + part.bytes, 0);
  return {
    files: parts.map((part, index) => {
      const label = partLabel(text, part, index);
      const facts = [kbFact(text, part.bytes)];
      if (filePart(part.ranges, index).kind === 'part') {
        facts.unshift(text.format(result.partPages, { pages: rangesText(part.ranges) }));
      }
      return { blob: part.blob, name: part.name, label, facts };
    }),
    preview: null,
    facts: [text.format(queue.count, { count: parts.length }), kbFact(text, total)],
    verdict: [],
    notices,
  };
}
