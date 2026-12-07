import { PDF_LIMITS } from '@formtools/shared/constants';
import { PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { FIXTURES, MULTIPAGE_PAGES, SINGLE_PAGE_TEXT } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { buildPdf, signedPdf } from '../test-support/pdf';
import { readWithPdfjs, type PdfjsPage } from '../test-support/pdfjs';
import { mergePdfs } from './merge';
import { splitPdf, type PdfPart, type SplitPlan } from './split';

const MULTIPAGE = readFixture(FIXTURES.pdfMultipage);
const SINGLE = readFixture(FIXTURES.pdfSingle);

function texts(pages: readonly PdfjsPage[]): string[] {
  return pages.map((page) => page.text);
}

/** A document whose page tree names itself as its parent: readable, but impossible to copy. */
function loopedPageTree(): Promise<Uint8Array> {
  return buildPdf((document) => {
    const root = document.catalog.get(PDFName.of('Pages'));
    if (root === undefined) throw new Error('no page tree');
    document.catalog.Pages().set(PDFName.of('Parent'), root);
  });
}

describe('merging PDFs', () => {
  it('joins every page in the order given, without the metadata', async () => {
    const progress: [number, number][] = [];
    const result = await mergePdfs([MULTIPAGE, SINGLE], {
      onProgress: (done, total) => progress.push([done, total]),
    });
    if (!result.ok) throw new Error(`merge failed: ${result.error.code}`);
    expect(result.value.verdict).toMatchObject({ ok: true, pageCount: 4 });
    const summary = await readWithPdfjs(result.value.bytes);
    expect(texts(summary.pages)).toEqual([
      ...MULTIPAGE_PAGES.map((page) => page.text),
      SINGLE_PAGE_TEXT,
    ]);
    for (const [index, page] of MULTIPAGE_PAGES.entries()) {
      expect(summary.pages[index]?.width).toBeCloseTo(page.width, 2);
      expect(summary.pages[index]?.height).toBeCloseTo(page.height, 2);
    }
    expect(summary).toMatchObject({ info: [], hasXmp: false });
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
    const reversed = await mergePdfs([SINGLE, MULTIPAGE]);
    if (!reversed.ok) throw new Error(`merge failed: ${reversed.error.code}`);
    expect(texts((await readWithPdfjs(reversed.value.bytes)).pages)[0]).toBe(SINGLE_PAGE_TEXT);
  });

  it('warns when a merged file was digitally signed', async () => {
    const plain = await mergePdfs([SINGLE, MULTIPAGE]);
    expect(plain).toMatchObject({ ok: true, value: { notices: [] } });
    const signed = await mergePdfs([SINGLE, await signedPdf(true)]);
    expect(signed).toMatchObject({ ok: true, value: { notices: ['signature-invalidated'] } });
  });

  it('needs two to fifty files, within the size limit together', async () => {
    for (const files of [
      [SINGLE],
      Array.from({ length: PDF_LIMITS.maxMergeFiles + 1 }, () => SINGLE),
    ]) {
      expect(await mergePdfs(files)).toMatchObject({ ok: false, error: { code: 'INPUT_INVALID' } });
    }
    expect(
      await mergePdfs([MULTIPAGE, MULTIPAGE], { maxBytes: MULTIPAGE.length + 1 }),
    ).toMatchObject({ ok: false, error: { code: 'FILE_TOO_LARGE' } });
  });

  it('names the file that cannot be merged', async () => {
    const cases: [Uint8Array[], string, number][] = [
      [[SINGLE, readFixture(FIXTURES.pdfEncrypted)], 'PDF_ENCRYPTED', 2],
      [[readFixture(FIXTURES.pdfCorrupt), SINGLE], 'PDF_CORRUPT', 1],
      [[SINGLE, SINGLE, readFixture(FIXTURES.photo)], 'FILE_TYPE_UNSUPPORTED', 3],
      [[SINGLE, await loopedPageTree()], 'PDF_CORRUPT', 2],
    ];
    for (const [files, code, fileNumber] of cases) {
      expect(await mergePdfs(files)).toMatchObject({
        ok: false,
        error: { code, details: { fileNumber } },
      });
    }
  });
});

describe('splitting PDFs', () => {
  async function split(plan: SplitPlan): Promise<{ parts: PdfPart[]; pages: string[][] }> {
    const result = await splitPdf(MULTIPAGE, plan);
    if (!result.ok) throw new Error(`split failed: ${result.error.code}`);
    const summaries = await Promise.all(result.value.map((part) => readWithPdfjs(part.bytes)));
    for (const summary of summaries) expect(summary).toMatchObject({ info: [], hasXmp: false });
    return { parts: result.value, pages: summaries.map((summary) => texts(summary.pages)) };
  }

  it('makes one file per page, keeping each page as it was', async () => {
    const progress: number[] = [];
    const result = await splitPdf(
      MULTIPAGE,
      { kind: 'each-page' },
      {
        onProgress: (done) => progress.push(done),
      },
    );
    if (!result.ok) throw new Error(`split failed: ${result.error.code}`);
    expect(result.value.map((part) => part.ranges)).toEqual([
      [{ from: 1, to: 1 }],
      [{ from: 2, to: 2 }],
      [{ from: 3, to: 3 }],
    ]);
    expect(result.value.every((part) => part.verdict.ok && part.verdict.pageCount === 1)).toBe(
      true,
    );
    expect(progress).toEqual([1, 2, 3]);
    const third = await readWithPdfjs(result.value[2]?.bytes ?? new Uint8Array());
    // Page three keeps its /Rotate 90.
    expect(third.pages[0]?.width).toBeCloseTo(MULTIPAGE_PAGES[2].width, 2);
    expect(third.pages[0]?.text).toBe(MULTIPAGE_PAGES[2].text);
  });

  it('makes one file per range, or one file from several ranges', async () => {
    const ranges = await split({
      kind: 'ranges',
      ranges: [
        { from: 1, to: 2 },
        { from: 3, to: 3 },
      ],
    });
    expect(ranges.pages).toEqual([['Page one', 'Page two'], ['Page three']]);
    expect(ranges.parts.map((part) => part.verdict.pageCount)).toEqual([2, 1]);
    const extracted = await split({
      kind: 'extract',
      ranges: [
        { from: 3, to: 3 },
        { from: 1, to: 3 },
      ],
    });
    expect(extracted.pages).toEqual([['Page three', 'Page one', 'Page two']]);
    expect(extracted.parts[0]?.ranges).toEqual([
      { from: 3, to: 3 },
      { from: 1, to: 3 },
    ]);
  });

  it('refuses ranges outside the document, naming its page count', async () => {
    const plans: SplitPlan[] = [
      { kind: 'ranges', ranges: [] },
      { kind: 'extract', ranges: [{ from: 0, to: 1 }] },
      { kind: 'ranges', ranges: [{ from: 2, to: 4 }] },
      { kind: 'ranges', ranges: [{ from: 2, to: 1 }] },
      { kind: 'extract', ranges: [{ from: 1.5, to: 2 }] },
    ];
    for (const plan of plans) {
      expect(await splitPdf(MULTIPAGE, plan)).toMatchObject({
        ok: false,
        error: { code: 'PDF_PAGE_RANGE_INVALID', details: { pageCount: 3 } },
      });
    }
  });

  it('warns on every part of a digitally signed file', async () => {
    const result = await splitPdf(await signedPdf(false), { kind: 'each-page' });
    if (!result.ok) throw new Error(`split failed: ${result.error.code}`);
    expect(result.value.map((part) => part.notices)).toEqual([['signature-invalidated']]);
  });

  it('refuses files it cannot read or copy', async () => {
    expect(await splitPdf(readFixture(FIXTURES.pdfPassword), { kind: 'each-page' })).toMatchObject({
      ok: false,
      error: { code: 'PDF_ENCRYPTED' },
    });
    expect(await splitPdf(await loopedPageTree(), { kind: 'each-page' })).toMatchObject({
      ok: false,
      error: { code: 'PDF_CORRUPT' },
    });
  });
});
