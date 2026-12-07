import { describe, expect, it, vi } from 'vitest';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { PDFJS_ASSETS } from '../test-support/pdfjs-assets';
import { compressPdf } from './compress';
import { loadPdfjs } from './pdfjs';

const imports = vi.hoisted(() => ({ attempts: 0 }));

vi.mock('pdfjs-dist/legacy/build/pdf.worker.mjs', () => {
  imports.attempts += 1;
  throw new Error('This browser cannot run pdf.js.');
});

describe('a browser that cannot load pdf.js', () => {
  it('gets PDF_RENDERER_UNSUPPORTED, and a later call tries again', async () => {
    expect(await loadPdfjs()).toMatchObject({
      ok: false,
      error: { code: 'PDF_RENDERER_UNSUPPORTED' },
    });
    expect(await loadPdfjs()).toMatchObject({ ok: false });
    expect(imports.attempts).toBe(2);
  });

  it('still compresses losslessly, and needs pdf.js only to save pages as pictures', async () => {
    const input = readFixture(FIXTURES.pdfMultipage);
    const compress = (maxBytes: number) =>
      compressPdf(input, { range: { minBytes: 0, maxBytes } }, PDFJS_ASSETS);
    expect(await compress(1_000_000)).toMatchObject({ ok: true, value: { raster: null } });
    expect(await compress(1000)).toMatchObject({
      ok: false,
      error: { code: 'PDF_RENDERER_UNSUPPORTED' },
    });
  });
});
