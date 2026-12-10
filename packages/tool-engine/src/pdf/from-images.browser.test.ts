import { describe, expect, it } from 'vitest';
import { asciiBytes, indexOfBytes } from '../core/bytes';
import type { CanvasPair } from '../image/canvas';
import { readJpegInfo, stripJpegMetadata } from '../image/jpeg';
import { ORIENTATIONS, type PdfRect } from '../image/orientation';
import { fetchFixture, pixelAt, quadrantsOf, UPRIGHT } from '../test-support/browser';
import { FIXTURES, PATTERN_SIZE, PHOTO_SIZE, QUADRANTS } from '../test-support/fixtures';
import { drawnPages, imageStreams, near, pageSizes } from '../test-support/pdf-browser';
import { imagesToPdf, type ImagesToPdfJob, type ImagesToPdfOptions } from './from-images';
import { layoutPage, mmToPoints, naturalSize, PAPER_POINTS, type PageLayout } from './geometry';
import type { SizedPdf } from './raster';

const JOB: ImagesToPdfJob = { pageSize: 'a4', marginMm: 10, range: null };
const FIT: Partial<ImagesToPdfJob> = { pageSize: 'fit', marginMm: 0 };

async function converted(
  files: readonly Uint8Array[],
  job: Partial<ImagesToPdfJob> = {},
  options: ImagesToPdfOptions = {},
): Promise<SizedPdf> {
  const result = await imagesToPdf(files, { ...JOB, ...job }, options);
  if (!result.ok) throw new Error(`JPG to PDF failed: ${result.error.code}`);
  return result.value;
}

function onlyPage(pages: readonly CanvasPair[]): CanvasPair {
  const [page] = pages;
  if (page === undefined) throw new Error('page missing');
  return page;
}

/** Where the photo fixture lands on an A4 page with 10 mm margins. */
function photoLayout(photo: Uint8Array): PageLayout {
  const density = readJpegInfo(photo)?.density ?? null;
  return layoutPage(naturalSize(PHOTO_SIZE, density), 'a4', mmToPoints(10));
}

/** The pixel at fractions (fx, fy) of `rect`, from its top left, on a page drawn at 72 dpi. */
function pixelIn(page: CanvasPair, layout: PageLayout, fx: number, fy: number) {
  const rect: PdfRect = layout.rect;
  const top = layout.page.height - rect.y - rect.height;
  return pixelAt(page, Math.round(rect.x + fx * rect.width), Math.round(top + fy * rect.height));
}

const FACE = { at: [0.5, 430 / 900], color: [222, 180, 150] } as const;

describe('JPG to PDF', () => {
  it('puts JPEGs in as they are, without their metadata, on a page turned to match', async () => {
    const photo = await fetchFixture(FIXTURES.photo);
    const result = await converted([photo]);
    expect(result).toMatchObject({
      raster: null,
      notices: [],
      verdict: { ok: true, pageCount: 1 },
    });
    expect(await imageStreams(result.bytes)).toEqual([stripJpegMetadata(photo)]);
    expect(indexOfBytes(result.bytes, asciiBytes('FixtureCam'))).toBe(-1);
    const [size] = await pageSizes(result.bytes);
    expect(size?.width).toBeCloseTo(PAPER_POINTS.a4.height, 6);
    expect(size?.height).toBeCloseTo(PAPER_POINTS.a4.width, 6);

    const layout = photoLayout(photo);
    const page = onlyPage(await drawnPages(result.bytes, 72));
    expect(near(pixelAt(page, 5, 5), [255, 255, 255], 4)).toBe(true);
    expect(near(pixelIn(page, layout, ...FACE.at), FACE.color, 30)).toBe(true);
    expect(near(pixelIn(page, layout, 0.1, 0.05), [124, 163, 230], 30)).toBe(true); // sky
    expect(near(pixelIn(page, layout, 0.1, 0.9), [95, 94, 70], 30)).toBe(true); // ground
  });

  it.each(ORIENTATIONS)('turns orientation-%i.jpg upright on the page', async (orientation) => {
    const jpeg = await fetchFixture(FIXTURES.orientation(orientation));
    const result = await converted([jpeg], FIT);
    expect(await imageStreams(result.bytes)).toEqual([stripJpegMetadata(jpeg)]);
    expect(await pageSizes(result.bytes)).toEqual([PATTERN_SIZE]);
    expect(quadrantsOf(onlyPage(await drawnPages(result.bytes, 144)))).toEqual(UPRIGHT);
  });

  it('decodes other formats and CMYK JPEGs, and puts transparency on white', async () => {
    const names = [
      FIXTURES.cmyk,
      FIXTURES.pngDensity,
      FIXTURES.webpLossy,
      FIXTURES.gif,
      FIXTURES.bmp,
    ];
    const files = await Promise.all(names.map((name) => fetchFixture(name)));
    const result = await converted(files, FIT);
    const streams = await imageStreams(result.bytes);
    expect(streams).toHaveLength(names.length);
    for (const [index, stream] of streams.entries()) {
      expect(stream).not.toEqual(files[index]);
      expect(readJpegInfo(stream)?.components).toBe(3);
    }
    for (const page of await drawnPages(result.bytes, 288)) {
      expect(quadrantsOf(page)).toEqual(UPRIGHT);
    }
    const transparent = await fetchFixture(FIXTURES.transparent);
    const alpha = await fetchFixture(FIXTURES.webpAlpha);
    const [clear, half] = await drawnPages((await converted([transparent, alpha], FIT)).bytes, 144);
    if (clear === undefined || half === undefined) throw new Error('pages missing');
    // Both are 60 × 40 px with a transparent left half; drawn at 144 dpi they are 120 × 80.
    expect(near(pixelAt(clear, 30, 40), [255, 255, 255], 4)).toBe(true);
    expect(near(pixelAt(clear, 90, 40), [30, 30, 220], 24)).toBe(true);
    expect(near(pixelAt(half, 30, 20), [255, 255, 255], 4)).toBe(true);
    expect(near(pixelAt(half, 90, 20), QUADRANTS.topRight, 40)).toBe(true);
  });

  it('places images at the size they state, on the page size chosen', async () => {
    const density = await fetchFixture(FIXTURES.density);
    // 60 × 40 px at 300 dpi are 14.4 × 9.6 points.
    const [stated] = await pageSizes((await converted([density], FIT)).bytes);
    expect(stated?.width).toBeCloseTo(14.4, 6);
    expect(stated?.height).toBeCloseTo(9.6, 6);
    const framed = await converted([density], { pageSize: 'fit', marginMm: 5 });
    expect((await pageSizes(framed.bytes))[0]?.width).toBeCloseTo(14.4 + 2 * mmToPoints(5), 6);
    const letter = await converted([await fetchFixture(FIXTURES.photo)], { pageSize: 'letter' });
    expect(await pageSizes(letter.bytes)).toEqual([{ width: 792, height: 612 }]);
  });

  it('keeps the order, one image per page, and reports progress', async () => {
    const names = [FIXTURES.photo, FIXTURES.grayscale, FIXTURES.orientation(6)];
    const files = await Promise.all(names.map((name) => fetchFixture(name)));
    const progress: [number, number][] = [];
    const result = await converted(
      files,
      {},
      { onProgress: (done, total) => progress.push([done, total]) },
    );
    expect(result.verdict).toMatchObject({ ok: true, pageCount: 3 });
    expect(await imageStreams(result.bytes)).toEqual(files.map((file) => stripJpegMetadata(file)));
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });
});

describe('JPG to PDF with a size limit', () => {
  it('keeps the images as they are when the file fits', async () => {
    const photo = await fetchFixture(FIXTURES.photo);
    const result = await converted([photo], { range: { minBytes: 0, maxBytes: 1_000_000 } });
    expect(result).toMatchObject({ raster: null, verdict: { ok: true } });
    expect(await imageStreams(result.bytes)).toEqual([stripJpegMetadata(photo)]);
  });

  it('saves the images at the finest level that fits, in the same places', async () => {
    const photo = await fetchFixture(FIXTURES.photo);
    const progress: [number, number][] = [];
    const range = { minBytes: 0, maxBytes: 100_000 };
    const result = await converted(
      [photo, photo],
      { range },
      { onProgress: (done, total) => progress.push([done, total]) },
    );
    expect(result.raster).not.toBeNull();
    expect(result.notices).toEqual([]);
    expect(result.verdict).toMatchObject({ ok: true, pageCount: 2 });
    expect(result.bytes.length).toBeLessThanOrEqual(range.maxBytes);
    const unlimited = await converted([photo, photo]);
    expect(await pageSizes(result.bytes)).toEqual(await pageSizes(unlimited.bytes));
    const layout = photoLayout(photo);
    for (const page of await drawnPages(result.bytes, 72)) {
      expect(near(pixelIn(page, layout, ...FACE.at), FACE.color, 40)).toBe(true);
    }
    // Two images: placing them, their pictures, and the pictures of up to 6 builds.
    const total = 2 * 8;
    expect(progress.at(-1)).toEqual([total, total]);
    expect(progress.every(([, of]) => of === total)).toBe(true);
  });

  it('pads a file under the minimum', async () => {
    const pattern = await fetchFixture(FIXTURES.orientation(1));
    const range = { minBytes: 10 * 1024, maxBytes: 20_000 };
    const result = await converted([pattern], { range });
    expect(result).toMatchObject({ raster: null, notices: ['padded'], verdict: { ok: true } });
    expect(result.bytes.length).toBeGreaterThanOrEqual(range.minBytes);
  });

  it('names the smallest file produced when nothing fits', async () => {
    const photo = await fetchFixture(FIXTURES.photo);
    expect(
      await imagesToPdf([photo], { ...JOB, range: { minBytes: 0, maxBytes: 2000 } }),
    ).toMatchObject({
      ok: false,
      error: { code: 'PDF_TARGET_UNREACHABLE', details: { targetKb: 2 } },
    });
    // The pattern alone fits under this limit, but not the file around it, nor any picture of it.
    const pattern = await fetchFixture(FIXTURES.orientation(1));
    const direct = await converted([pattern]);
    const maxBytes = (stripJpegMetadata(pattern)?.length ?? 0) + 1;
    const result = await imagesToPdf([pattern], { ...JOB, range: { minBytes: 0, maxBytes } });
    if (result.ok) throw new Error('the limit was met');
    expect(result.error.code).toBe('PDF_TARGET_UNREACHABLE');
    expect(Number(result.error.details?.smallestKb)).toBeLessThanOrEqual(
      Math.ceil(direct.bytes.length / 100) / 10,
    );
  });
});

describe('JPG to PDF input checks', () => {
  it('refuses empty lists, too many files and invalid settings', async () => {
    const tiny = await fetchFixture(FIXTURES.tinyJpeg);
    const invalid = { ok: false, error: { code: 'INPUT_INVALID' } };
    expect(await imagesToPdf([], JOB)).toMatchObject(invalid);
    expect(
      await imagesToPdf(
        Array.from({ length: 51 }, () => tiny),
        JOB,
      ),
    ).toMatchObject(invalid);
    for (const marginMm of [-1, 51, Number.NaN]) {
      expect(await imagesToPdf([tiny], { ...JOB, marginMm })).toMatchObject(invalid);
    }
    const range = { minBytes: 5, maxBytes: 4 };
    expect(await imagesToPdf([tiny], { ...JOB, range })).toMatchObject(invalid);
    // Jobs arrive from links and worker messages, so the page size is checked when it runs.
    const job = { ...JOB };
    Reflect.set(job, 'pageSize', 'a3');
    expect(await imagesToPdf([tiny], job)).toMatchObject(invalid);
  });

  it('names the file that cannot be used', async () => {
    const tiny = await fetchFixture(FIXTURES.tinyJpeg);
    const cases: [string, string][] = [
      [FIXTURES.truncated, 'FILE_CORRUPT'],
      [FIXTURES.pdfSingle, 'FILE_TYPE_UNSUPPORTED'],
      [FIXTURES.empty, 'FILE_EMPTY'],
      [FIXTURES.random, 'FILE_TYPE_UNSUPPORTED'],
    ];
    for (const [name, code] of cases) {
      expect(await imagesToPdf([tiny, await fetchFixture(name)], JOB)).toMatchObject({
        ok: false,
        error: { code, details: { fileNumber: 2 } },
      });
    }
  });

  it('applies the size limits for each image and for all of them together', async () => {
    const photo = await fetchFixture(FIXTURES.photo);
    const tiny = await fetchFixture(FIXTURES.tinyJpeg);
    expect(await imagesToPdf([photo, tiny], JOB, { maxBytes: 100_000 })).toMatchObject({
      ok: false,
      error: { code: 'FILES_TOO_LARGE' },
    });
    expect(await imagesToPdf([tiny, photo], JOB, { imageMaxBytes: 100_000 })).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE', details: { fileNumber: 2 } },
    });
  });
});
