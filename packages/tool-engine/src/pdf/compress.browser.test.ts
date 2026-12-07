import type { ByteRange } from '@formtools/shared/units';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { CanvasPair } from '../image/canvas';
import { fetchFixture, nearestQuadrant, pixelAt } from '../test-support/browser';
import { FIXTURES } from '../test-support/fixtures';
import { signedPdf } from '../test-support/pdf';
import { PDFJS_ASSETS } from '../test-support/pdfjs-assets';
import { compressPdf, RASTER_LEVELS, type CompressedPdf, type RasterLevel } from './compress';
import { compressPdfLossless } from './lossless';
import type { PdfTaskOptions } from './open';
import { openForRendering } from './render';

const A4 = { width: 595.28, height: 841.89 };
/** Where photoPdf() draws the photo (1200 × 900 px) on its A4 page, in points from the bottom. */
const PHOTO_RECT = { x: 50, y: 400, width: 480, height: 360 };

async function addPhoto(document: PDFDocument, width: number, height: number): Promise<void> {
  const photo = await document.embedJpg(await fetchFixture(FIXTURES.photo));
  document.addPage([width, height]).drawImage(photo, { x: 0, y: 0, width, height });
}

/**
 * Two pages: the photo (270 KB) on an A4 page, then a 300 × 200 pt page, turned a quarter
 * clockwise, that the quadrant pattern fills.
 */
async function photoPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const photo = await document.embedJpg(await fetchFixture(FIXTURES.photo));
  document.addPage([A4.width, A4.height]).drawImage(photo, PHOTO_RECT);
  const pattern = await document.embedJpg(await fetchFixture(FIXTURES.orientation(1)));
  const turned = document.addPage([300, 200]);
  turned.setRotation(degrees(90));
  turned.drawImage(pattern, { x: 0, y: 0, width: 300, height: 200 });
  return document.save({ useObjectStreams: false, addDefaultPage: false });
}

/** The photo filling a 200 × 150 pt page: as pictures, even the finest level is far smaller. */
async function smallPhotoPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  await addPhoto(document, 200, 150);
  return document.save({ useObjectStreams: false, addDefaultPage: false });
}

/** Pages of dense text: tiny as a PDF, far larger as pictures. */
async function textPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < 2; index += 1) {
    const page = document.addPage([A4.width, A4.height]);
    for (let line = 0; line < 60; line += 1) {
      const text = `Line ${String(line + 1)}: the quick brown fox jumps over the lazy dog 0123456789`;
      page.drawText(text, { x: 40, y: 800 - line * 12.5, size: 10, font });
    }
  }
  return document.save({ useObjectStreams: false, addDefaultPage: false });
}

async function losslessSize(bytes: Uint8Array): Promise<number> {
  const result = await compressPdfLossless(bytes, { range: null });
  if (!result.ok) throw new Error(`lossless re-save failed: ${result.error.code}`);
  return result.value.bytes.length;
}

async function compressed(
  bytes: Uint8Array,
  range: ByteRange,
  options: PdfTaskOptions = {},
): Promise<CompressedPdf> {
  const result = await compressPdf(bytes, { range }, PDFJS_ASSETS, options);
  if (!result.ok) throw new Error(`compress failed: ${result.error.code}`);
  return result.value;
}

async function unreachable(bytes: Uint8Array, maxBytes: number): Promise<number> {
  const result = await compressPdf(bytes, { range: { minBytes: 0, maxBytes } }, PDFJS_ASSETS);
  if (result.ok) throw new Error('compress unexpectedly fit');
  expect(result.error).toMatchObject({
    code: 'PDF_TARGET_UNREACHABLE',
    details: { targetKb: maxBytes / 1000 },
  });
  return Number(result.error.details?.smallestKb);
}

function levelIndex(level: RasterLevel | null): number {
  return level === null ? -1 : RASTER_LEVELS.indexOf(level);
}

async function drawnPages(bytes: Uint8Array): Promise<CanvasPair[]> {
  const opened = await openForRendering(bytes, PDFJS_ASSETS);
  if (!opened.ok) throw new Error(`open failed: ${opened.error.code}`);
  const pages: CanvasPair[] = [];
  for (let number = 1; number <= opened.value.pageCount; number += 1) {
    const rendered = await opened.value.render(number, 72);
    if (!rendered.ok) throw new Error(`render failed: ${rendered.error.code}`);
    pages.push(rendered.value.image);
  }
  await opened.value.close();
  return pages;
}

function near(actual: readonly number[], expected: readonly number[], tolerance: number): boolean {
  return expected.every((value, index) => Math.abs((actual[index] ?? -1) - value) <= tolerance);
}

describe('compress PDF to a size with pages as pictures', () => {
  it('rebuilds every page as one picture at its displayed size', async () => {
    const progress: [number, number][] = [];
    const result = await compressed(
      await photoPdf(),
      { minBytes: 0, maxBytes: 150_000 },
      { onProgress: (done, total) => progress.push([done, total]) },
    );
    expect(result.notices).toEqual(['rasterized']);
    expect(result.verdict).toMatchObject({ ok: true, pageCount: 2 });
    expect(result.bytes.length).toBeLessThanOrEqual(150_000);
    expect(levelIndex(result.raster)).toBeGreaterThanOrEqual(0);

    const document = await PDFDocument.load(result.bytes);
    const pages = document.getPages().map((page) => ({
      ...page.getSize(),
      rotation: page.getRotation().angle,
    }));
    expect(pages).toHaveLength(2);
    expect(pages[0]?.width).toBeCloseTo(A4.width, 2);
    expect(pages[0]?.height).toBeCloseTo(A4.height, 2);
    // The turned page keeps its look: 200 × 300 pt upright instead of 300 × 200 pt turned.
    expect(pages[1]).toEqual({ width: 200, height: 300, rotation: 0 });

    const [photoPage, turnedPage] = await drawnPages(result.bytes);
    if (photoPage === undefined || turnedPage === undefined) throw new Error('pages missing');
    const top = A4.height - (PHOTO_RECT.y + PHOTO_RECT.height);
    const inPhoto = (x: number, y: number) =>
      pixelAt(photoPage, Math.round(PHOTO_RECT.x + x * 0.4), Math.round(top + y * 0.4));
    expect(near(pixelAt(photoPage, 20, 20), [255, 255, 255], 8)).toBe(true);
    expect(near(inPhoto(600, 430), [222, 180, 150], 40)).toBe(true); // face
    expect(near(inPhoto(100, 50), [124, 163, 230], 40)).toBe(true); // sky
    expect(near(inPhoto(100, 800), [95, 94, 70], 40)).toBe(true); // ground
    // Turned a quarter clockwise, the pattern's top left shows at the top right.
    expect(nearestQuadrant(pixelAt(turnedPage, 150, 75))).toBe('topLeft');
    expect(nearestQuadrant(pixelAt(turnedPage, 150, 225))).toBe('topRight');
    expect(nearestQuadrant(pixelAt(turnedPage, 50, 225))).toBe('bottomRight');
    expect(nearestQuadrant(pixelAt(turnedPage, 50, 75))).toBe('bottomLeft');

    const total = 2 * 7;
    expect(progress.at(-1)).toEqual([total, total]);
    expect(progress.every(([, of]) => of === total)).toBe(true);
    expect(progress.every(([done], index) => done >= (progress[index - 1]?.[0] ?? 0))).toBe(true);
  });

  it('uses the finest level that fits', async () => {
    const input = await smallPhotoPdf();
    const finest = await compressed(input, {
      minBytes: 0,
      maxBytes: (await losslessSize(input)) - 1,
    });
    expect(finest.raster).toEqual(RASTER_LEVELS.at(-1));
    // A byte less than that file needs a coarser level, and so on down.
    const coarser = await compressed(input, { minBytes: 0, maxBytes: finest.bytes.length - 1 });
    expect(levelIndex(coarser.raster)).toBeLessThan(levelIndex(finest.raster));
    const coarser2 = await compressed(input, { minBytes: 0, maxBytes: coarser.bytes.length - 1 });
    expect(levelIndex(coarser2.raster)).toBeLessThan(levelIndex(coarser.raster));
    expect(coarser2.verdict.ok).toBe(true);
  });

  it('pads pictures that are under the minimum even at the finest level', async () => {
    const input = await smallPhotoPdf();
    const finest = await compressed(input, {
      minBytes: 0,
      maxBytes: (await losslessSize(input)) - 1,
    });
    const range = { minBytes: finest.bytes.length + 5000, maxBytes: finest.bytes.length + 10_000 };
    const result = await compressed(input, range);
    expect(result).toMatchObject({ raster: finest.raster, notices: ['rasterized', 'padded'] });
    expect(result.verdict.ok).toBe(true);
    expect(result.bytes.length).toBeGreaterThanOrEqual(range.minBytes);
    expect(result.bytes.length).toBeLessThanOrEqual(range.maxBytes);
  });

  it('still warns about a digital signature', async () => {
    const document = await PDFDocument.load(await signedPdf(true), { updateMetadata: false });
    await addPhoto(document, 200, 150);
    const input = await document.save({ useObjectStreams: false, addDefaultPage: false });
    const result = await compressed(input, {
      minBytes: 0,
      maxBytes: (await losslessSize(input)) - 1,
    });
    expect(result.notices).toEqual(['rasterized', 'signature-invalidated']);
    expect(result.verdict).toMatchObject({ ok: true, pageCount: 2 });
  });

  it('names the smallest size reached when even the coarsest level is too large', async () => {
    const input = await photoPdf();
    const smallestKb = await unreachable(input, 5000);
    expect(smallestKb).toBeGreaterThan(5);
    expect(smallestKb).toBeLessThan((await losslessSize(input)) / 1000);
  });

  it('names the lossless size when pictures cannot get smaller than it', async () => {
    const input = await textPdf();
    const kept = await losslessSize(input);
    expect(await unreachable(input, 1000)).toBe(Math.ceil(kept / 100) / 10);
  });
});
