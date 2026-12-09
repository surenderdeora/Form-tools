import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asciiBytes, indexOfBytes } from '../core/bytes';
import { FIXTURES, PATTERN_SIZE } from '../test-support/fixtures';
import { readFixture, sharpMetadata } from '../test-support/node';
import { changeDensity, isValidDpi } from './dpi';
import { inspectImage } from './inspect';
import { parseJpeg, readJpegInfo, setJpegOrientation, stripJpegMetadata } from './jpeg';
import { parsePng } from './png';

function changed(bytes: Uint8Array, dpi: number): Uint8Array {
  const result = changeDensity(bytes, dpi);
  if (!result.ok) throw new Error(result.error.code);
  return result.value.bytes;
}

/** The compressed image data: everything from the first scan to the end of the image. */
function scanData(bytes: Uint8Array): Uint8Array {
  const layout = parseJpeg(bytes);
  if (layout === null) throw new Error('not a JPEG');
  return bytes.subarray(layout.scanStart, layout.end);
}

describe('changing the DPI of a JPEG', () => {
  it('rewrites the density, removes metadata and copies the image data unchanged', async () => {
    const photo = readFixture(FIXTURES.photo);
    const result = changeDensity(photo, 300);
    if (!result.ok) throw new Error(result.error.code);
    // libvips wrote its default of 1 pixel per millimetre (25.4 dpi) into the Exif header.
    expect(result.value).toMatchObject({
      kind: 'jpeg',
      previous: { x: 25, y: 25 },
      verdict: {
        ok: true,
        info: { kind: 'jpeg', density: { x: 300, y: 300 } },
        checks: [
          { kind: 'format', ok: true, expected: ['jpeg'], actual: 'jpeg' },
          { kind: 'dpi', ok: true, expected: 300, actual: { x: 300, y: 300 } },
        ],
      },
    });
    const { bytes } = result.value;
    expect(readJpegInfo(bytes)).toMatchObject({ density: { x: 300, y: 300 }, hasMetadata: false });
    expect(scanData(bytes)).toEqual(scanData(photo));
    expect(indexOfBytes(bytes, asciiBytes('FixtureCam'))).toBe(-1);
    expect(indexOfBytes(bytes, asciiBytes('ICC_PROFILE'))).toBeGreaterThan(0);
    expect((await sharpMetadata(bytes)).density).toBe(300);
  });

  it('keeps a turned photo turned, with nothing else in its Exif header', async () => {
    const turned = readFixture(FIXTURES.orientation(6));
    const bytes = changed(turned, 200);
    expect(inspectImage(bytes)).toMatchObject({
      ok: true,
      value: { orientation: 6, ...PATTERN_SIZE, density: { x: 200, y: 200 }, hasMetadata: false },
    });
    expect(changeDensity(turned, 200)).toMatchObject({ value: { previous: { x: 25, y: 25 } } });
    const metadata = await sharpMetadata(bytes);
    expect(metadata).toMatchObject({ orientation: 6, density: 200 });
    expect(scanData(bytes)).toEqual(scanData(turned));
  });

  it('round-trips every density a JFIF header can hold', () => {
    const tiny = readFixture(FIXTURES.tinyJpeg);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 0xffff }), (dpi) => {
        const result = changeDensity(tiny, dpi);
        return result.ok && readJpegInfo(result.value.bytes)?.density?.x === dpi;
      }),
    );
  });
});

describe('changing the DPI of a PNG', () => {
  it('replaces pHYs, removes Exif and text chunks and keeps the image data', async () => {
    const png = readFixture(FIXTURES.pngDensity);
    const result = changeDensity(png, 96);
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value).toMatchObject({ kind: 'png', previous: { x: 300, y: 300 } });
    const layout = parsePng(result.value.bytes);
    expect(layout?.chunks.map((chunk) => chunk.type)).toEqual([
      'IHDR',
      'pHYs',
      'iCCP',
      'IDAT',
      'IEND',
    ]);
    const data = (bytes: Uint8Array) =>
      parsePng(bytes)?.chunks.find((chunk) => chunk.type === 'IDAT')?.data;
    expect(data(result.value.bytes)).toEqual(data(png));
    expect((await sharpMetadata(result.value.bytes)).density).toBe(96);
  });
});

describe('refusing what cannot change', () => {
  it('names the problem for bad values and files', () => {
    for (const dpi of [0, -1, 1.5, 0x10000, Number.NaN]) {
      expect(isValidDpi(dpi)).toBe(false);
      expect(changeDensity(readFixture(FIXTURES.tinyJpeg), dpi)).toMatchObject({
        ok: false,
        error: { code: 'INPUT_INVALID' },
      });
    }
    for (const name of [FIXTURES.webpLossy, FIXTURES.pdfSingle]) {
      expect(changeDensity(readFixture(name), 300)).toMatchObject({
        ok: false,
        error: { code: 'FILE_TYPE_UNSUPPORTED', details: { accepted: 'JPG, PNG' } },
      });
    }
    expect(changeDensity(readFixture(FIXTURES.empty), 300)).toMatchObject({
      ok: false,
      error: { code: 'FILE_EMPTY' },
    });
    expect(changeDensity(readFixture(FIXTURES.photo), 300, 1000)).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE' },
    });
    expect(changeDensity(readFixture(FIXTURES.truncated), 300)).toMatchObject({
      ok: false,
      error: { code: 'FILE_CORRUPT' },
    });
    const transparent = readFixture(FIXTURES.transparent);
    expect(changeDensity(transparent.subarray(0, transparent.length - 12), 300)).toMatchObject({
      ok: false,
      error: { code: 'FILE_CORRUPT' },
    });
  });
});

describe('metadata flags around orientation', () => {
  it('count an Exif header with only the orientation as no metadata', () => {
    const stripped = stripJpegMetadata(readFixture(FIXTURES.tinyJpeg)) ?? new Uint8Array();
    expect(readJpegInfo(setJpegOrientation(stripped, 3) ?? new Uint8Array())?.hasMetadata).toBe(
      false,
    );
    // libvips writes more than the orientation (resolution tags), which is metadata.
    expect(readJpegInfo(readFixture(FIXTURES.orientation(3)))?.hasMetadata).toBe(true);
  });
});
