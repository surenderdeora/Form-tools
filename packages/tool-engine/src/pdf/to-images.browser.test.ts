import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  darkBounds,
  decodeOrThrow,
  fetchFixture,
  nearestQuadrant,
  pixelAt,
  type Box,
} from '../test-support/browser';
import { FIXTURES } from '../test-support/fixtures';
import { PDFJS_ASSETS } from '../test-support/pdfjs-assets';
import type { CanvasPair } from '../image/canvas';
import { CanvasLimitError, EngineCanvasFactory, NoFilterFactory } from './pdfjs';
import { openForRendering } from './render';
import { pdfToImages, type PageImage, type PdfToImagesJob } from './to-images';

const JOB: PdfToImagesJob = { ranges: null, dpi: 72, quality: 0.92 };

async function convert(
  job: Partial<PdfToImagesJob>,
  bytes?: Uint8Array,
): ReturnType<typeof pdfToImages> {
  const input = bytes ?? (await fetchFixture(FIXTURES.pdfMultipage));
  return pdfToImages(input, { ...JOB, ...job }, PDFJS_ASSETS);
}

async function converted(job: Partial<PdfToImagesJob>, bytes?: Uint8Array): Promise<PageImage[]> {
  const result = await convert(job, bytes);
  if (!result.ok) throw new Error(`PDF to JPG failed: ${result.error.code}`);
  return result.value;
}

async function picture(image: PageImage): Promise<CanvasPair> {
  return (await decodeOrThrow(image.bytes)).image;
}

function near(actual: readonly number[], expected: readonly number[], tolerance: number): boolean {
  return expected.every((value, index) => Math.abs((actual[index] ?? -1) - value) <= tolerance);
}

async function onePagePdf(width: number, height: number, draw?: (document: PDFDocument) => void) {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.addPage([width, height]);
  draw?.(document);
  return document.save({ useObjectStreams: false, addDefaultPage: false });
}

describe('PDF to JPG', () => {
  it('draws every page as a JPEG that states its resolution', async () => {
    const images = await converted({});
    expect(images.map((image) => image.page)).toEqual([1, 2, 3]);
    expect(images.map((image) => image.size)).toEqual([
      { width: 595, height: 842 },
      { width: 792, height: 612 },
      { width: 842, height: 595 },
    ]);
    for (const image of images) {
      expect(image.verdict.ok).toBe(true);
      expect(image.verdict.info).toMatchObject({ kind: 'jpeg', density: { x: 72, y: 72 } });
      expect(image.notices).toEqual([]);
    }
  });

  it('draws text, shapes and images where the PDF puts them', async () => {
    const [first, second, third] = await Promise.all((await converted({})).map(picture));
    if (first === undefined || second === undefined || third === undefined) {
      throw new Error('pages missing');
    }
    // Page one: a blue rectangle 200 × 100 pt at (72, 600) and "Page one" at (72, 760).
    expect(near(pixelAt(first, 172, 192), [51, 102, 204], 16)).toBe(true);
    const title = darkBounds(first, { left: 60, top: 50, right: 300, bottom: 100 });
    if (title === null) throw new Error('no text on page one');
    expect(Math.abs(title.left - 72)).toBeLessThanOrEqual(3);
    expect(title.right - title.left).toBeGreaterThan(60);
    // Page two: the quadrant photo, 300 × 200 pt at (72, 200).
    expect(nearestQuadrant(pixelAt(second, 147, 262))).toBe('topLeft');
    expect(nearestQuadrant(pixelAt(second, 297, 262))).toBe('topRight');
    expect(nearestQuadrant(pixelAt(second, 147, 362))).toBe('bottomLeft');
    expect(nearestQuadrant(pixelAt(second, 297, 362))).toBe('bottomRight');
    // Page three turns a quarter clockwise: its title runs down near the right edge.
    const turned = darkBounds(third, { left: 700, top: 40, right: 841, bottom: 300 });
    if (turned === null) throw new Error('no text on page three');
    expect(turned.bottom - turned.top).toBeGreaterThan(turned.right - turned.left);
  });

  it('converts the chosen pages in the order given, reporting progress', async () => {
    const progress: [number, number][] = [];
    const result = await pdfToImages(
      await fetchFixture(FIXTURES.pdfMultipage),
      {
        ...JOB,
        ranges: [
          { from: 3, to: 3 },
          { from: 1, to: 1 },
        ],
      },
      PDFJS_ASSETS,
      { onProgress: (done, total) => progress.push([done, total]) },
    );
    if (!result.ok) throw new Error(`PDF to JPG failed: ${result.error.code}`);
    expect(result.value.map((image) => image.page)).toEqual([3, 1]);
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('draws at the resolution asked for, lower only for pages too large for a canvas', async () => {
    const [sharp] = await converted({ dpi: 150, ranges: [{ from: 1, to: 1 }] });
    expect(sharp).toMatchObject({ size: { width: 1240, height: 1754 }, dpi: 150, notices: [] });
    expect(sharp?.verdict.info).toMatchObject({ density: { x: 150, y: 150 } });
    const [wide] = await converted({}, await onePagePdf(5000, 2000));
    expect(wide).toMatchObject({
      size: { width: 4028, height: 1611 },
      dpi: 58,
      notices: ['resolution-reduced'],
    });
    expect(wide?.verdict.ok).toBe(true);
  });

  it('prints filled-in form fields', async () => {
    const bytes = await onePagePdf(300, 200, (document) => {
      const field = document.getForm().createTextField('name');
      field.setText('RAHUL KUMAR');
      field.addToPage(document.getPage(0), { x: 20, y: 80, width: 260, height: 40 });
    });
    const [image] = await converted({}, bytes);
    if (image === undefined) throw new Error('no page');
    // The field's box spans x 20–280 and y 80–120 from the bottom, so rows 80–120 from the top.
    const field: Box = { left: 24, top: 84, right: 276, bottom: 116 };
    const text = darkBounds(await picture(image), field);
    if (text === null) throw new Error('the field value was not drawn');
    expect(text.right - text.left).toBeGreaterThan(60);
  });

  it('refuses invalid settings, ranges and files', async () => {
    for (const job of [
      { dpi: 35 },
      { dpi: 601 },
      { dpi: 150.5 },
      { quality: 1.5 },
      { quality: Number.NaN },
    ]) {
      expect(await convert(job)).toMatchObject({ ok: false, error: { code: 'INPUT_INVALID' } });
    }
    for (const ranges of [[], [{ from: 2, to: 4 }]]) {
      expect(await convert({ ranges })).toMatchObject({
        ok: false,
        error: { code: 'PDF_PAGE_RANGE_INVALID', details: { pageCount: 3 } },
      });
    }
    const files: [string, string][] = [
      [FIXTURES.pdfEncrypted, 'PDF_ENCRYPTED'],
      [FIXTURES.pdfPassword, 'PDF_ENCRYPTED'],
      [FIXTURES.pdfCorrupt, 'PDF_CORRUPT'],
      [FIXTURES.pdfEmpty, 'FILE_EMPTY'],
      [FIXTURES.photo, 'FILE_TYPE_UNSUPPORTED'],
    ];
    for (const [name, code] of files) {
      expect(await convert({}, await fetchFixture(name))).toMatchObject({
        ok: false,
        error: { code },
      });
    }
    const multipage = await fetchFixture(FIXTURES.pdfMultipage);
    expect(await pdfToImages(multipage, JOB, PDFJS_ASSETS, { maxBytes: 1000 })).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE' },
    });
    const empty = await PDFDocument.create({ updateMetadata: false });
    await empty.embedFont(StandardFonts.Helvetica);
    const noPages = await empty.save({ addDefaultPage: false });
    expect(await convert({}, noPages)).toMatchObject({
      ok: false,
      error: { code: 'PDF_CORRUPT' },
    });
  });
});

describe('the page renderer', () => {
  it('refuses page numbers outside the document', async () => {
    const opened = await openForRendering(await fetchFixture(FIXTURES.pdfSingle), PDFJS_ASSETS);
    if (!opened.ok) throw new Error(`open failed: ${opened.error.code}`);
    for (const number of [0, 2, 1.5]) {
      expect(await opened.value.render(number, 72)).toMatchObject({
        ok: false,
        error: { code: 'PDF_PAGE_RANGE_INVALID', details: { pageCount: 1 } },
      });
    }
    const rendered = await opened.value.render(1, 72);
    expect(rendered).toMatchObject({ ok: true, value: { dpi: 72 } });
    await opened.value.close();
  });

  it('gives pdf.js canvases within the limits and no SVG filters', () => {
    const factory = new EngineCanvasFactory();
    const entry = factory.create(10.7, 5.2);
    expect([entry.canvas?.width, entry.canvas?.height]).toEqual([10, 5]);
    factory.reset(entry, 20, 30);
    expect([entry.canvas?.width, entry.canvas?.height]).toEqual([20, 30]);
    factory.destroy(entry);
    expect(entry).toEqual({ canvas: null, context: null });
    expect(() => {
      factory.reset(entry, 1, 1);
    }).toThrow();
    factory.destroy(entry);
    expect(() => factory.create(100_000, 100_000)).toThrow(CanvasLimitError);
    const filters = new NoFilterFactory();
    const names = [
      filters.addFilter(),
      filters.addHCMFilter(),
      filters.addAlphaFilter(),
      filters.addLuminosityFilter(),
      filters.addKnockoutFilter(),
      filters.addHighlightHCMFilter(),
      filters.addSelectionHCMFilter(),
      filters.addSelectionFilter(),
    ];
    expect(new Set(names)).toEqual(new Set(['none']));
    expect(filters.createSelectionStyle()).toBeNull();
    expect(() => {
      filters.destroy();
    }).not.toThrow();
  });
});
