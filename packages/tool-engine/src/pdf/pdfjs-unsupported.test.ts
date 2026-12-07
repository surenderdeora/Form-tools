import { describe, expect, it, vi } from 'vitest';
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
});
