import { describe, expect, it } from 'vitest';
import type { ImageCheck } from '@formtools/tool-engine/image/verdict';
import { blobOf, imageFileName, pdfFileName, zipFileName } from './files';
import { verdictParts } from './verdict';

describe('download names', () => {
  it('state the tool, the pixels and the size in KB, rounded up', () => {
    expect(
      imageFileName('photo-resizer', { width: 200, height: 230, bytes: 49_357, format: 'jpeg' }),
    ).toBe('photo-resizer-200x230-50kb.jpg');
    expect(
      imageFileName('image-converter', { width: 1, height: 1, bytes: 12, format: 'webp' }),
    ).toBe('image-converter-1x1-1kb.webp');
    expect(pdfFileName('compress-pdf', 100_000)).toBe('compress-pdf-100kb.pdf');
    expect(pdfFileName('split-pdf', 100_001, { kind: 'part', number: 3 })).toBe(
      'split-pdf-part-3-101kb.pdf',
    );
    expect(pdfFileName('split-pdf', 20_000, { kind: 'page', number: 4 })).toBe(
      'split-pdf-page-4-20kb.pdf',
    );
    expect(
      imageFileName(
        'pdf-to-jpg',
        { width: 1240, height: 1754, bytes: 209_001, format: 'jpeg' },
        { kind: 'page', number: 12 },
      ),
    ).toBe('pdf-to-jpg-page-12-1240x1754-210kb.jpg');
    expect(zipFileName('resize-image-to-kb', 12)).toBe('resize-image-to-kb-12-files.zip');
  });
});

describe('engine output as a Blob', () => {
  it('keeps the bytes and the type, without copying ordinary memory', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]).subarray(1, 3);
    const blob = blobOf(bytes, 'image/png');
    expect(blob.type).toBe('image/png');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([2, 3]);
    const shared = new Uint8Array(new SharedArrayBuffer(2));
    shared.set([7, 8]);
    expect([...new Uint8Array(await blobOf(shared, 'application/pdf').arrayBuffer())]).toEqual([
      7, 8,
    ]);
  });
});

describe('the verdict line', () => {
  const info = { width: 200, height: 230 };
  const checks: ImageCheck[] = [
    { kind: 'format', ok: true, expected: ['jpeg'], actual: 'jpeg' },
    { kind: 'bytes', ok: true, expected: { minBytes: 20_480, maxBytes: 50_000 }, actual: 49_000 },
    { kind: 'width', ok: true, expected: 200, actual: info.width },
    { kind: 'height', ok: false, expected: 240, actual: info.height },
    { kind: 'dpi', ok: true, expected: 300, actual: { x: 300, y: 300 } },
  ];

  it('lists each requirement once, width and height together, in the order checked', () => {
    expect(verdictParts(checks)).toEqual([
      { ok: true, requirement: { kind: 'format', formats: ['jpeg'] } },
      { ok: true, requirement: { kind: 'bytes', minKb: 20, maxKb: 50 } },
      { ok: false, requirement: { kind: 'pixels', width: 200, height: 240 } },
      { ok: true, requirement: { kind: 'dpi', dpi: 300 } },
    ]);
  });

  it('never overstates a minimum and leaves out a minimum of zero', () => {
    expect(
      verdictParts([
        { kind: 'bytes', ok: true, expected: { minBytes: 10_753, maxBytes: 20_500 }, actual: 1 },
        { kind: 'pages', ok: true, expected: 3, actual: 3 },
        { kind: 'height', ok: true, expected: 60, actual: 60 },
      ]),
    ).toEqual([
      { ok: true, requirement: { kind: 'bytes', minKb: 10.5, maxKb: 20.5 } },
      { ok: true, requirement: { kind: 'pages', pages: 3 } },
      { ok: true, requirement: { kind: 'pixels', width: null, height: 60 } },
    ]);
    expect(
      verdictParts([
        { kind: 'bytes', ok: true, expected: { minBytes: 0, maxBytes: 1000 }, actual: 1 },
      ]),
    ).toEqual([{ ok: true, requirement: { kind: 'bytes', minKb: null, maxKb: 1 } }]);
  });
});
