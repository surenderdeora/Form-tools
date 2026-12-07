import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { readWithPdfjs } from '../test-support/pdfjs';
import { PDFJS_ASSETS } from '../test-support/pdfjs-assets';
import { compressPdf, type CompressPdfJob } from './compress';
import { compressPdfLossless } from './lossless';

// Paths that never draw a page, so they run in Node; pages as pictures are tested in browsers.

async function losslessBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const result = await compressPdfLossless(bytes, { range: null });
  if (!result.ok) throw new Error(`lossless re-save failed: ${result.error.code}`);
  return result.value.bytes;
}

function compress(bytes: Uint8Array, range: CompressPdfJob['range'], maxBytes?: number) {
  return compressPdf(bytes, { range }, PDFJS_ASSETS, maxBytes === undefined ? {} : { maxBytes });
}

describe('compress PDF to a size, without drawing pages', () => {
  it('keeps the lossless re-save when it fits, so text stays text', async () => {
    const input = readFixture(FIXTURES.pdfMultipage);
    const result = await compress(input, { minBytes: 0, maxBytes: 1_000_000 });
    if (!result.ok) throw new Error(`compress failed: ${result.error.code}`);
    expect(result.value).toMatchObject({ raster: null, verdict: { ok: true, pageCount: 3 } });
    expect(result.value.notices).not.toContain('rasterized');
    expect(result.value.bytes).toEqual(await losslessBytes(input));
  });

  it('pads the lossless re-save up to the minimum', async () => {
    const input = readFixture(FIXTURES.pdfSingle);
    const range = { minBytes: 10 * 1024, maxBytes: 20_000 };
    const result = await compress(input, range);
    if (!result.ok) throw new Error(`compress failed: ${result.error.code}`);
    expect(result.value).toMatchObject({
      raster: null,
      notices: ['padded'],
      verdict: { ok: true },
    });
    expect(result.value.bytes.length).toBeGreaterThanOrEqual(range.minBytes);
    expect(result.value.bytes.length).toBeLessThanOrEqual(range.maxBytes);
    expect((await readWithPdfjs(result.value.bytes)).pages).toHaveLength(1);
  });

  it('refuses impossible ranges and files it cannot open', async () => {
    const input = readFixture(FIXTURES.pdfSingle);
    const ranges = [
      { minBytes: 10, maxBytes: 5 },
      { minBytes: -1, maxBytes: 5 },
      { minBytes: 0, maxBytes: 0 },
      { minBytes: Number.NaN, maxBytes: 5 },
    ];
    for (const range of ranges) {
      expect(await compress(input, range)).toMatchObject({
        ok: false,
        error: { code: 'INPUT_INVALID' },
      });
    }
    const range = { minBytes: 0, maxBytes: 1000 };
    const files: [string, string][] = [
      [FIXTURES.pdfEncrypted, 'PDF_ENCRYPTED'],
      [FIXTURES.pdfCorrupt, 'PDF_CORRUPT'],
      [FIXTURES.photo, 'FILE_TYPE_UNSUPPORTED'],
    ];
    for (const [name, code] of files) {
      expect(await compress(readFixture(name), range)).toMatchObject({
        ok: false,
        error: { code },
      });
    }
    expect(await compress(input, range, 100)).toMatchObject({
      ok: false,
      error: { code: 'FILE_TOO_LARGE' },
    });
  });
});
