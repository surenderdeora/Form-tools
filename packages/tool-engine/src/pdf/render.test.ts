import { CANVAS_LIMITS } from '@formtools/shared/constants';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadPdfjs, openParameters } from './pdfjs';
import { pixelSize } from './geometry';
import { fittingDpi } from './render';

const A4 = { width: 595.28, height: 841.89 };

function fits(points: { width: number; height: number }, dpi: number): boolean {
  const { width, height } = pixelSize(points, dpi);
  return (
    Math.max(width, height) <= CANVAS_LIMITS.workingMaxSide &&
    width * height <= CANVAS_LIMITS.maxPixels
  );
}

describe('page pixels', () => {
  it('turns points into pixels at a resolution', () => {
    expect(pixelSize(A4, 72)).toEqual({ width: 595, height: 842 });
    expect(pixelSize(A4, 150)).toEqual({ width: 1240, height: 1754 });
    expect(pixelSize({ width: 0, height: 0 }, 300)).toEqual({ width: 1, height: 1 });
  });

  it('keeps the resolution when the page fits and lowers it when it does not', () => {
    expect(fittingDpi(A4, 300)).toBe(300);
    // A3 at 300 dpi would be 4961 px high.
    expect(fittingDpi({ width: 841.89, height: 1190.55 }, 300)).toBe(247);
    expect(fittingDpi({ width: 5000, height: 2000 }, 72)).toBe(58);
    expect(fittingDpi({ width: 14_400, height: 14_400 }, 150)).toBe(20);
    // 649.586 pt at 454 dpi is 4096.03 px, which rounds to the largest side allowed.
    expect(fittingDpi({ width: 1, height: 649.585_903_083_700_5 }, 455)).toBe(454);
  });

  it('property: the resolution is the highest whole one that fits', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 14_400, noNaN: true }),
        fc.double({ min: 1, max: 14_400, noNaN: true }),
        fc.integer({ min: 36, max: 600 }),
        (width, height, dpi) => {
          const points = { width, height };
          const fitted = fittingDpi(points, dpi);
          return (
            fitted >= 1 &&
            fitted <= dpi &&
            fits(points, fitted) &&
            (fitted === dpi || !fits(points, fitted + 1))
          );
        },
      ),
    );
  });
});

describe('pdf.js set-up', () => {
  // The first call imports pdf.js inside the test: 3.5 MB of JavaScript, instrumented for
  // coverage, which took more than the default 5 s while every package's suite ran at once.
  const importTimeoutMs = 30_000;

  it(
    'hands pdf.js a copy of the file, its data folders and, in a worker, the global scope',
    async () => {
      const loaded = await loadPdfjs();
      if (!loaded.ok) throw new Error('pdf.js did not load in Node');
      const bytes = new Uint8Array([1, 2, 3]);
      const assets = { cMapUrl: '/c/', wasmUrl: '/w/', iccUrl: '/i/' };
      const parameters = openParameters(loaded.value, bytes, assets);
      expect(parameters).toMatchObject({ cMapUrl: '/c/', cMapPacked: true, wasmUrl: '/w/' });
      expect(parameters.data).toEqual(bytes);
      expect(parameters.data).not.toBe(bytes);
      // Node has no document, as a worker has none.
      expect(parameters.ownerDocument).toBe(globalThis);
    },
    importTimeoutMs,
  );
});
