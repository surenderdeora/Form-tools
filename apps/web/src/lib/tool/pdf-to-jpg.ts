/**
 * PDF to JPG (AGENTS.md §5, ADR-0068): every page, or the pages typed, drawn as JPG pictures at
 * a resolution and quality people choose. Each page is a file of its own, named after its page
 * number, and all of them download together as a ZIP.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import type { ToolDefaults } from '@formtools/shared/tools';
import { MIME_TYPES } from '@formtools/tool-engine/core/detect';
import type { PageRange } from '@formtools/tool-engine/pdf/pages';
import type { PageImage, PageImageNotice } from '@formtools/tool-engine/pdf/to-images';
import { CONVERT_FIELDS } from './convert';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { blobOf, imageFileName } from './files';
import { PAGES_FIELD, readPagesField } from './pdf-output';
import { fieldText } from './size-settings';
import type { WorkspaceText } from './text';
import { kbFact, type ItemView } from './view';

export type PdfToJpgDefaults = Extract<ToolDefaults, { readonly engine: 'pdf-to-jpg' }>;

export const PDF_TO_JPG_FIELDS = {
  pages: PAGES_FIELD,
  dpi: {
    kind: 'number',
    param: 'dpi',
    min: PDF_LIMITS.minRenderDpi,
    max: PDF_LIMITS.maxRenderDpi,
    whole: true,
  },
  quality: CONVERT_FIELDS.quality,
} as const satisfies FieldSpecs;

export type PdfToJpgSettings = FieldValues<typeof PDF_TO_JPG_FIELDS>;
export type PdfToJpgProblems = FieldProblems<typeof PDF_TO_JPG_FIELDS>;

export function pdfToJpgDefaults(defaults: PdfToJpgDefaults): PdfToJpgSettings {
  return {
    pages: '',
    dpi: fieldText(defaults.dpi),
    quality: fieldText(Math.round(defaults.quality * 100)),
  };
}

export interface PdfToJpgJob {
  /** The pages typed, or null for every page. */
  readonly ranges: readonly PageRange[] | null;
  readonly dpi: number;
  /** JPEG quality, 0–1. */
  readonly quality: number;
}

export type PdfToJpgPlan =
  | { readonly ok: true; readonly job: PdfToJpgJob }
  | { readonly ok: false; readonly problems: PdfToJpgProblems };

export function planPdfToJpg(settings: PdfToJpgSettings): PdfToJpgPlan {
  const problems: PdfToJpgProblems = {};
  const pages = readPagesField(settings.pages);
  if (!pages.ok) problems.pages = pages.problem;
  const number = (field: 'dpi' | 'quality'): number | null => {
    const read = readNumberField(PDF_TO_JPG_FIELDS[field], settings[field]);
    if (!read.ok) problems[field] = read.problem;
    else if (read.value === null) problems[field] = { kind: 'required' };
    return read.ok ? read.value : null;
  };
  const dpi = number('dpi');
  const quality = number('quality');
  if (!pages.ok || dpi === null || quality === null) return { ok: false, problems };
  return { ok: true, job: { ranges: pages.value, dpi, quality: quality / 100 } };
}

export interface PageOutput {
  readonly page: number;
  readonly blob: Blob;
  readonly name: string;
  readonly bytes: number;
  readonly width: number;
  readonly height: number;
  /** The resolution the page was drawn at. */
  readonly dpi: number;
  readonly notices: readonly PageImageNotice[];
}

export interface PagesOutput {
  readonly pages: readonly PageOutput[];
  /** The resolution asked for, which pages too large for this device were drawn below. */
  readonly dpi: number;
}

export function toPagesOutput(
  images: readonly PageImage[],
  dpi: number,
  tool: string,
): PagesOutput {
  return {
    dpi,
    pages: images.map((image) => ({
      page: image.page,
      blob: blobOf(image.bytes, MIME_TYPES.jpeg),
      name: imageFileName(
        tool,
        { ...image.size, bytes: image.bytes.length, format: 'jpeg' },
        { kind: 'page', number: image.page },
      ),
      bytes: image.bytes.length,
      width: image.size.width,
      height: image.size.height,
      dpi: image.dpi,
      notices: image.notices,
    })),
  };
}

export function pageBlobs(output: PagesOutput): readonly Blob[] {
  return output.pages.map((page) => page.blob);
}

function pageNotice(
  text: WorkspaceText,
  notice: PageImageNotice,
  page: PageOutput,
  requested: number,
): string {
  return text.format(text.messages.notices.page[notice], {
    page: String(page.page),
    requested: text.number(requested),
    dpi: text.number(page.dpi),
  });
}

/** One picture per page, the first beside the original, each with its own download. */
export function pagesView(output: PagesOutput, text: WorkspaceText): ItemView {
  const { result } = text.messages;
  const [first] = output.pages;
  const total = output.pages.reduce((sum, page) => sum + page.bytes, 0);
  return {
    files: output.pages.map((page) => ({
      blob: page.blob,
      name: page.name,
      label: text.format(result.pageFile, { page: String(page.page) }),
      facts: [
        kbFact(text, page.bytes),
        text.format(result.pixels, {
          width: text.number(page.width),
          height: text.number(page.height),
        }),
      ],
      picture: true,
    })),
    preview: first === undefined ? null : first.blob,
    facts: [
      text.format(result.pages, { count: output.pages.length }),
      kbFact(text, total),
      text.format(result.dpi, { dpi: text.number(output.dpi) }),
    ],
    verdict: [],
    notices: output.pages.flatMap((page) =>
      page.notices.map((notice) => pageNotice(text, notice, page, output.dpi)),
    ),
  };
}
