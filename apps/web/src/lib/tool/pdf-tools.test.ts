import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@formtools/shared/errors';
import { PDF_LIMITS } from '@formtools/shared/constants';
import {
  getTool,
  PRESET_PAGE_BY_SLUG,
  type ToolDefaults,
  type ToolSlug,
} from '@formtools/shared/tools';
import type { PdfResult } from '@formtools/tool-engine/pdf/output';
import type { SizedPdf } from '@formtools/tool-engine/pdf/raster';
import type { PdfPart } from '@formtools/tool-engine/pdf/split';
import type { PageImage } from '@formtools/tool-engine/pdf/to-images';
import { imageResult } from '@/test/tool-results';
import { combineKey, type CombineState } from './combine-store';
import { compressPdfDefaults, planCompressPdf } from './compress-pdf';
import { readFieldQuery, writeFieldQuery } from './fields';
import { jpgToPdfDefaults, planJpgToPdf } from './jpg-to-pdf';
import { workspaceText } from './page-text';
import { pdfView, rangesText, readPagesField, toPdfOutput, type PdfOutput } from './pdf-output';
import {
  PDF_TO_JPG_FIELDS,
  pagesView,
  pdfToJpgDefaults,
  planPdfToJpg,
  toPagesOutput,
} from './pdf-to-jpg';
import { planSplitPdf, splitPdfDefaults, splitView, toSplitOutput } from './split-pdf';
import { createWorkspaceText, type WorkspaceText } from './text';
import { combineStatusText } from './view';

vi.mock('next-intl/server', () => import('@/test/intl'));

type EngineDefaults<E extends ToolDefaults['engine']> = Extract<
  ToolDefaults,
  { readonly engine: E }
>;

function hasEngine<E extends ToolDefaults['engine']>(
  defaults: ToolDefaults,
  engine: E,
): defaults is EngineDefaults<E> {
  return defaults.engine === engine;
}

function defaultsOf<E extends ToolDefaults['engine']>(
  slug: ToolSlug,
  engine: E,
): EngineDefaults<E> {
  const { defaults } = getTool(slug);
  if (!hasEngine(defaults, engine)) throw new Error(`${slug} has another engine`);
  return defaults;
}

async function english(): Promise<WorkspaceText> {
  return createWorkspaceText(await workspaceText('en'));
}

function pdfResult(bytes: number, pageCount: number, extra: Partial<PdfResult> = {}): PdfResult {
  return {
    bytes: new Uint8Array(bytes),
    verdict: { ok: true, bytes, pageCount, checks: [] },
    notices: [],
    ...extra,
  };
}

describe('the pages people type', () => {
  it('reads numbers and ranges, with any dash, and leaves the last page to the engine', () => {
    expect(readPagesField('')).toEqual({ ok: true, value: null });
    expect(readPagesField('  ')).toEqual({ ok: true, value: null });
    expect(readPagesField('1-3, 5,8–10,')).toEqual({
      ok: true,
      value: [
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 8, to: 10 },
      ],
    });
    expect(readPagesField('999')).toEqual({ ok: true, value: [{ from: 999, to: 999 }] });
  });

  it('says how to type them when they cannot be read', () => {
    for (const typed of ['3-1', 'abc', '0', '1-', ',']) {
      expect(readPagesField(typed), typed).toEqual({ ok: false, problem: { kind: 'pageRanges' } });
    }
    expect(readPagesField('1,'.repeat(PDF_LIMITS.maxRangeText))).toEqual({
      ok: false,
      problem: { kind: 'tooLong', max: PDF_LIMITS.maxRangeText },
    });
  });

  it('are written as people read them, without group separators', () => {
    expect(
      rangesText([
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 1000, to: 1002 },
      ]),
    ).toBe('1–3, 5, 1000–1002');
  });

  it('go into the address as typed, and a link with too long a list is ignored', () => {
    const defaults = pdfToJpgDefaults(defaultsOf('pdf-to-jpg', 'pdf-to-jpg'));
    const typed = { ...defaults, pages: '2-4, 7' };
    const query = writeFieldQuery(PDF_TO_JPG_FIELDS, typed, defaults, new URLSearchParams());
    expect(query.toString()).toBe('pages=2-4%2C+7');
    expect(readFieldQuery(PDF_TO_JPG_FIELDS, query, defaults)).toEqual(typed);
    const long = new URLSearchParams({ pages: '1'.repeat(PDF_LIMITS.maxRangeText + 1) });
    expect(readFieldQuery(PDF_TO_JPG_FIELDS, long, defaults)).toEqual(defaults);
    expect(writeFieldQuery(PDF_TO_JPG_FIELDS, defaults, defaults, query).toString()).toBe('');
  });
});

describe('compress PDF', () => {
  const defaults = defaultsOf('compress-pdf', 'pdf-compress');

  it('starts without loss, and a size preset page under its limit', () => {
    expect(compressPdfDefaults(defaults, null)).toEqual({ mode: 'lossless', maxKb: '', minKb: '' });
    const preset = PRESET_PAGE_BY_SLUG.get('compress-pdf-to-200kb') ?? null;
    expect(compressPdfDefaults(defaults, preset)).toEqual({
      mode: 'target',
      maxKb: '200',
      minKb: '',
    });
  });

  it('needs a maximum only for a size limit, counted the strict way', () => {
    expect(planCompressPdf({ mode: 'lossless', maxKb: 'x', minKb: '' })).toEqual({
      ok: true,
      job: { kind: 'lossless' },
    });
    expect(planCompressPdf({ mode: 'target', maxKb: '', minKb: '' })).toEqual({
      ok: false,
      problems: { maxKb: { kind: 'required' } },
    });
    expect(planCompressPdf({ mode: 'target', maxKb: '200', minKb: '100' })).toEqual({
      ok: true,
      job: { kind: 'target', range: { minBytes: 102_400, maxBytes: 200_000 } },
    });
    expect(planCompressPdf({ mode: 'target', maxKb: '100', minKb: '100' })).toMatchObject({
      ok: false,
      problems: { minKb: { kind: 'minAboveMax' } },
    });
  });

  it('shows the size, pages and checks of the PDF, and whether its pages became pictures', async () => {
    const text = await english();
    const sized: SizedPdf = {
      ...pdfResult(180_500, 3, { notices: ['rasterized', 'signature-invalidated'] }),
      verdict: {
        ok: true,
        bytes: 180_500,
        pageCount: 3,
        checks: [
          {
            kind: 'bytes',
            ok: true,
            expected: { minBytes: 0, maxBytes: 200_000 },
            actual: 180_500,
          },
          { kind: 'pages', ok: true, expected: 3, actual: 3 },
        ],
      },
      raster: { dpi: 150, quality: 0.8 },
    };
    const output = toPdfOutput(sized, 'compress-pdf');
    expect(output).toMatchObject({ name: 'compress-pdf-181kb.pdf', pageCount: 3, rasterDpi: 150 });
    expect(output.blob.type).toBe('application/pdf');
    const view = pdfView(output, text);
    expect(view.facts).toEqual([
      '176.3 KB',
      '1,80,500 bytes',
      '3 pages',
      'Pages as pictures at 150 DPI',
    ]);
    expect(view.preview).toBeNull();
    expect(view.verdict.map((part) => part.requirement.kind)).toEqual(['bytes', 'pages']);
    expect(view.notices).toEqual([
      text.messages.notices.pdf.rasterized,
      text.messages.notices.pdf['signature-invalidated'],
    ]);
    const kept = toPdfOutput(pdfResult(1_000, 1), 'merge-pdf');
    expect(kept.rasterDpi).toBeNull();
    expect(pdfView(kept, text).facts).toEqual(['1 KB', '1,000 bytes', '1 page']);
  });
});

describe('PDF to JPG', () => {
  it('starts with every page at the tool’s DPI and quality', () => {
    expect(pdfToJpgDefaults(defaultsOf('pdf-to-jpg', 'pdf-to-jpg'))).toEqual({
      pages: '',
      dpi: '150',
      quality: '85',
    });
    expect(planPdfToJpg({ pages: '', dpi: '150', quality: '85' })).toEqual({
      ok: true,
      job: { ranges: null, dpi: 150, quality: 0.85 },
    });
    expect(planPdfToJpg({ pages: '2, 4-5', dpi: '300', quality: '90' })).toEqual({
      ok: true,
      job: {
        ranges: [
          { from: 2, to: 2 },
          { from: 4, to: 5 },
        ],
        dpi: 300,
        quality: 0.9,
      },
    });
  });

  it('says what to fix in each field', () => {
    expect(planPdfToJpg({ pages: '5-2', dpi: '', quality: '0' })).toEqual({
      ok: false,
      problems: {
        pages: { kind: 'pageRanges' },
        dpi: { kind: 'required' },
        quality: { kind: 'range', min: 1, max: 100, whole: true },
      },
    });
    expect(planPdfToJpg({ pages: '', dpi: '1000', quality: '85' })).toEqual({
      ok: false,
      problems: {
        dpi: {
          kind: 'range',
          min: PDF_LIMITS.minRenderDpi,
          max: PDF_LIMITS.maxRenderDpi,
          whole: true,
        },
      },
    });
  });

  it('names each page, lists them with their own downloads and explains lower DPI', async () => {
    const text = await english();
    const { verdict } = imageResult();
    const page = (number: number, dpi: number): PageImage => ({
      page: number,
      bytes: new Uint8Array(20_000 * number),
      size: { width: 1240, height: 1754 },
      dpi,
      verdict,
      notices: dpi < 150 ? ['resolution-reduced'] : [],
    });
    const output = toPagesOutput([page(2, 150), page(3, 100)], 150, 'pdf-to-jpg');
    expect(output.pages.map((entry) => entry.name)).toEqual([
      'pdf-to-jpg-page-2-1240x1754-40kb.jpg',
      'pdf-to-jpg-page-3-1240x1754-60kb.jpg',
    ]);
    const view = pagesView(output, text);
    expect(view.preview).toBe(output.pages[0]?.blob);
    expect(view.files.map((file) => [file.label, file.facts, file.picture])).toEqual([
      ['Page 2', ['39.1 KB', '1,240 × 1,754 px'], true],
      ['Page 3', ['58.6 KB', '1,240 × 1,754 px'], true],
    ]);
    expect(view.facts).toEqual(['2 pages', '97.7 KB', '150 DPI']);
    expect(view.verdict).toEqual([]);
    expect(view.notices).toEqual([
      'Page 3 is too large to draw at 150 DPI on this device, so it was drawn at 100 DPI.',
    ]);
  });
});

describe('split PDF', () => {
  it('needs pages for ranges and for the pages kept, and none for every page', () => {
    expect(splitPdfDefaults(defaultsOf('split-pdf', 'pdf-split'))).toEqual({
      mode: 'ranges',
      pages: '',
    });
    expect(planSplitPdf({ mode: 'each-page', pages: 'x' })).toEqual({
      ok: true,
      plan: { kind: 'each-page' },
    });
    for (const mode of ['ranges', 'extract'] as const) {
      expect(planSplitPdf({ mode, pages: '' })).toEqual({
        ok: false,
        problems: { pages: { kind: 'pageRanges' } },
      });
      expect(planSplitPdf({ mode, pages: '3, 1-2' })).toEqual({
        ok: true,
        plan: {
          kind: mode,
          ranges: [
            { from: 3, to: 3 },
            { from: 1, to: 2 },
          ],
        },
      });
    }
  });

  function part(bytes: number, ranges: PdfPart['ranges'], signed = false): PdfPart {
    const pageCount = ranges.reduce((sum, range) => sum + range.to - range.from + 1, 0);
    return {
      ...pdfResult(bytes, pageCount, { notices: signed ? ['signature-invalidated'] : [] }),
      ranges,
    };
  }

  it('names a part of one page after it, and lists every part with its pages', async () => {
    const text = await english();
    const output = toSplitOutput(
      [part(30_000, [{ from: 1, to: 3 }], true), part(9_000, [{ from: 4, to: 4 }], true)],
      'split-pdf',
    );
    expect(output.parts.map((entry) => entry.name)).toEqual([
      'split-pdf-part-1-30kb.pdf',
      'split-pdf-page-4-9kb.pdf',
    ]);
    const view = splitView(output, text);
    expect(view.files.map((file) => [file.label, file.facts])).toEqual([
      ['Part 1', ['Pages 1–3', '29.3 KB']],
      ['Page 4', ['8.8 KB']],
    ]);
    expect(view.facts).toEqual(['2 files', '38.1 KB']);
    // The same notice for every part shows once.
    expect(view.notices).toEqual([text.messages.notices.pdf['signature-invalidated']]);
  });

  it('shows one PDF like any result, with the pages it kept', async () => {
    const text = await english();
    const ranges = [
      { from: 5, to: 5 },
      { from: 1, to: 2 },
    ];
    const output = toSplitOutput([part(12_000, ranges)], 'split-pdf');
    expect(output.parts[0]?.name).toBe('split-pdf-12kb.pdf');
    const view = splitView(output, text);
    expect(view.files).toHaveLength(1);
    expect(view.files[0]?.label).toBeUndefined();
    expect(view.facts).toEqual(['11.7 KB', '12,000 bytes', '3 pages', 'Pages 5, 1–2']);
  });
});

describe('JPG to PDF', () => {
  it('starts from the tool’s page size and margin, without a size limit', () => {
    expect(jpgToPdfDefaults(defaultsOf('jpg-to-pdf', 'jpg-to-pdf'))).toEqual({
      pageSize: 'a4',
      marginMm: '10',
      maxKb: '',
    });
    expect(planJpgToPdf({ pageSize: 'fit', marginMm: '0', maxKb: '' })).toEqual({
      ok: true,
      job: { pageSize: 'fit', marginMm: 0, range: null },
    });
    expect(planJpgToPdf({ pageSize: 'letter', marginMm: '12.5', maxKb: '500' })).toEqual({
      ok: true,
      job: { pageSize: 'letter', marginMm: 12.5, range: { minBytes: 0, maxBytes: 500_000 } },
    });
  });

  it('needs a margin, and a size limit that can be read', () => {
    expect(planJpgToPdf({ pageSize: 'a4', marginMm: '', maxKb: 'abc' })).toEqual({
      ok: false,
      problems: {
        marginMm: { kind: 'required' },
        maxKb: { kind: 'range', min: 0.1, max: 100_000, whole: false },
      },
    });
    expect(planJpgToPdf({ pageSize: 'a4', marginMm: '51', maxKb: '' })).toEqual({
      ok: false,
      problems: {
        marginMm: { kind: 'range', min: 0, max: PDF_LIMITS.maxMarginMm, whole: false },
      },
    });
  });
});

describe('the status line of a tool that makes one file from several', () => {
  const output = toPdfOutput(pdfResult(2_000, 2), 'merge-pdf');
  const file = new File(['a'], 'a.pdf');
  const files = [
    { id: '1', file },
    { id: '2', file },
  ];
  const state = (overrides: Partial<CombineState<PdfOutput>>): CombineState<PdfOutput> => ({
    files,
    status: 'idle',
    progress: null,
    output: null,
    error: null,
    key: null,
    ...overrides,
  });

  it('says what is happening, what is ready and what went wrong', async () => {
    const text = await english();
    const status = (overrides: Partial<CombineState<PdfOutput>>, ready = true) =>
      combineStatusText(text, state(overrides), pdfView, ready, 2);
    expect(status({ files: [] })).toBe('');
    expect(status({ status: 'processing' })).toBe(text.messages.queue.processing);
    expect(status({ status: 'waiting' }, false)).toBe(text.messages.problems.summary);
    expect(status({ files: [{ id: '1', file }] })).toBe('');
    expect(
      status({ status: 'failed', error: new AppError('PDF_CORRUPT', { fileNumber: 2 }) }),
    ).toBe(`File 2: ${text.errors.PDF_CORRUPT}`);
    expect(status({ status: 'done', output, key: combineKey('merge', files) })).toBe(
      'merge-pdf-2kb.pdf is ready.',
    );
    expect(status({ status: 'waiting', output })).toBe('');
  });
});
