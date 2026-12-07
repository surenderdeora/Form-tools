import { PDF_LIMITS } from '@formtools/shared/constants';
import { PDF_PAGE_SIZES } from '@formtools/shared/tools';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { layoutPage, mmToPoints, naturalSize, PAPER_POINTS } from './geometry';

const MARGIN = mmToPoints(10);

describe('paper and units', () => {
  it('knows A4 and Letter in points, and converts millimetres', () => {
    expect(PAPER_POINTS.a4.width).toBeCloseTo(595.28, 2);
    expect(PAPER_POINTS.a4.height).toBeCloseTo(841.89, 2);
    expect(PAPER_POINTS.letter).toEqual({ width: 612, height: 792 });
    expect(mmToPoints(25.4)).toBeCloseTo(72, 10);
    expect(MARGIN).toBeCloseTo(28.35, 2);
  });
});

describe('the printed size of an image', () => {
  it('uses the resolution the image states, and one point per pixel otherwise', () => {
    const scan = naturalSize({ width: 2480, height: 3508 }, { x: 300, y: 300 });
    expect(scan.width).toBeCloseTo(595.2, 6);
    expect(scan.height).toBeCloseTo(841.92, 6);
    const pixels = { width: 100, height: 50 };
    expect(naturalSize(pixels, null)).toEqual(pixels);
    expect(naturalSize({ width: 300, height: 300 }, { x: 300, y: 150 })).toEqual({
      width: 72,
      height: 144,
    });
    // 1 dpi or 10 000 dpi are mistakes, not sizes.
    for (const dpi of [1, 35, 2401, 10_000]) {
      expect(naturalSize(pixels, { x: dpi, y: dpi })).toEqual(pixels);
    }
    expect(naturalSize(pixels, { x: 300, y: 1 })).toEqual(pixels);
  });
});

describe('placing an image on a page', () => {
  it('turns A4 and Letter to match the image and shrinks large images inside the margins', () => {
    const wide = layoutPage({ width: 4000, height: 3000 }, 'a4', MARGIN);
    expect(wide.page).toEqual({ width: PAPER_POINTS.a4.height, height: PAPER_POINTS.a4.width });
    // The page's height decides: 595.28 − 2 × 28.35 points.
    expect(wide.rect.height).toBeCloseTo(PAPER_POINTS.a4.width - 2 * MARGIN, 6);
    expect(wide.rect.width / wide.rect.height).toBeCloseTo(4 / 3, 9);
    expect(wide.rect.y).toBeCloseTo(MARGIN, 6);
    expect(wide.rect.x).toBeCloseTo((wide.page.width - wide.rect.width) / 2, 6);
    const tall = layoutPage({ width: 1000, height: 3000 }, 'letter', 0);
    expect(tall.page).toEqual(PAPER_POINTS.letter);
    expect(tall.rect).toMatchObject({ y: 0, width: 264, height: 792 });
    // Square images stay on portrait pages.
    expect(layoutPage({ width: 900, height: 900 }, 'a4', MARGIN).page).toEqual(PAPER_POINTS.a4);
  });

  it('never enlarges small images, and centres them', () => {
    expect(layoutPage({ width: 100, height: 150 }, 'a4', MARGIN).rect).toEqual({
      x: (PAPER_POINTS.a4.width - 100) / 2,
      y: (PAPER_POINTS.a4.height - 150) / 2,
      width: 100,
      height: 150,
    });
  });

  it('makes pages the size of the image plus the margins, within the largest page size', () => {
    expect(layoutPage({ width: 100, height: 150 }, 'fit', 20)).toEqual({
      page: { width: 140, height: 190 },
      rect: { x: 20, y: 20, width: 100, height: 150 },
    });
    expect(layoutPage({ width: 30_000, height: 15_000 }, 'fit', 0).page).toEqual({
      width: PDF_LIMITS.maxPagePoints,
      height: PDF_LIMITS.maxPagePoints / 2,
    });
  });

  it('property: the image keeps its shape, is never enlarged and stays inside the margins', () => {
    const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, b);
    fc.assert(
      fc.property(
        fc.double({ min: 0.1, max: 100_000, noNaN: true }),
        fc.double({ min: 0.1, max: 100_000, noNaN: true }),
        fc.constantFrom(...PDF_PAGE_SIZES),
        fc.double({ min: 0, max: mmToPoints(PDF_LIMITS.maxMarginMm), noNaN: true }),
        (width, height, pageSize, margin) => {
          const { page, rect } = layoutPage({ width, height }, pageSize, margin);
          const slack = 1e-6;
          return (
            close(rect.width / rect.height, width / height) &&
            rect.width <= width + slack &&
            rect.height <= height + slack &&
            rect.x >= margin - slack &&
            rect.y >= margin - slack &&
            rect.x + rect.width <= page.width - margin + slack &&
            rect.y + rect.height <= page.height - margin + slack &&
            Math.max(page.width, page.height) <= PDF_LIMITS.maxPagePoints + slack
          );
        },
      ),
    );
  });
});
