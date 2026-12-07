import { PDF_LIMITS } from '@formtools/shared/constants';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { eachPage, isValidPageRange, pagesInRanges, parsePageRanges } from './pages';

describe('page ranges', () => {
  it('reads numbers, ranges and the dashes phones type', () => {
    expect(parsePageRanges('1-3, 5, 8–10,12 — 12', 12)).toEqual({
      ok: true,
      value: [
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 8, to: 10 },
        { from: 12, to: 12 },
      ],
    });
    expect(parsePageRanges(' 2 ,, 1 ,', 3)).toEqual({
      ok: true,
      value: [
        { from: 2, to: 2 },
        { from: 1, to: 1 },
      ],
    });
  });

  it('refuses ranges this document cannot have, naming its page count', () => {
    const pageCount = 5;
    const invalid = ['', ' , ', '0', '6', '3-2', '1-6', 'a', '1-', '-2', '1.5', '1 2', '1-2-3'];
    for (const text of invalid) {
      expect(parsePageRanges(text, pageCount)).toMatchObject({
        ok: false,
        error: { code: 'PDF_PAGE_RANGE_INVALID', details: { pageCount } },
      });
    }
    const long = `${'1,'.repeat(PDF_LIMITS.maxRangeText / 2)}1`;
    expect(parsePageRanges(long, pageCount)).toMatchObject({ ok: false });
  });

  it('checks ranges given as numbers', () => {
    expect(isValidPageRange({ from: 1, to: 3 }, 3)).toBe(true);
    expect(isValidPageRange({ from: 0, to: 1 }, 3)).toBe(false);
    expect(isValidPageRange({ from: 2, to: 1 }, 3)).toBe(false);
    expect(isValidPageRange({ from: 1, to: 4 }, 3)).toBe(false);
    expect(isValidPageRange({ from: 1.5, to: 2 }, 3)).toBe(false);
    expect(isValidPageRange({ from: 1, to: Number.NaN }, 3)).toBe(false);
  });

  it('lists the pages of ranges in order, each once', () => {
    expect(
      pagesInRanges([
        { from: 4, to: 5 },
        { from: 1, to: 2 },
        { from: 2, to: 4 },
      ]),
    ).toEqual([4, 5, 1, 2, 3]);
    expect(eachPage(3)).toEqual([
      { from: 1, to: 1 },
      { from: 2, to: 2 },
      { from: 3, to: 3 },
    ]);
  });

  it('property: written ranges read back as the same pages', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500 }),
        fc.array(fc.tuple(fc.nat(), fc.nat()), { minLength: 1, maxLength: 8 }),
        (pageCount, pairs) => {
          const ranges = pairs.map(([first, second]) => {
            const [one, two] = [(first % pageCount) + 1, (second % pageCount) + 1];
            return { from: Math.min(one, two), to: Math.max(one, two) };
          });
          const text = ranges
            .map(({ from, to }) => (from === to ? `${from}` : `${from}-${to}`))
            .join(', ');
          const parsed = parsePageRanges(text, pageCount);
          return (
            parsed.ok &&
            JSON.stringify(pagesInRanges(parsed.value)) === JSON.stringify(pagesInRanges(ranges))
          );
        },
      ),
    );
  });
});
