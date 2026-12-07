import { NAME_DATE_STRIP } from '@formtools/shared/constants';
import type { StripDateFormat } from '@formtools/shared/tools';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  fitLines,
  fitStripText,
  formatStripDate,
  heightWithStrip,
  isValidStripRatio,
  lineCandidates,
  normalizeName,
  placeLines,
  stripHeightIn,
  stripText,
  stripTextBox,
  type MeasureText,
} from './strip';

/** A model font: every character 0.6 em wide, ink 0.72 em above and 0.2 em below the baseline. */
const monospace: MeasureText = (text, fontPx) => ({
  left: 0,
  right: Array.from(text).length * 0.6 * fontPx,
  ascent: 0.72 * fontPx,
  descent: 0.2 * fontPx,
});

describe('the printed date', () => {
  it('prints day, month and year with the chosen separator', () => {
    expect(formatStripDate('2026-03-07', 'DD/MM/YYYY')).toBe('07/03/2026');
    expect(formatStripDate('2026-03-07', 'DD-MM-YYYY')).toBe('07-03-2026');
    expect(formatStripDate('2026-12-25', 'DD.MM.YYYY')).toBe('25.12.2026');
    expect(formatStripDate('2024-02-29', 'DD/MM/YYYY')).toBe('29/02/2024');
  });

  it('refuses impossible and malformed dates', () => {
    expect(formatStripDate('2025-02-29', 'DD/MM/YYYY')).toBeNull();
    expect(formatStripDate('2026-13-01', 'DD/MM/YYYY')).toBeNull();
    expect(formatStripDate('7-3-2026', 'DD/MM/YYYY')).toBeNull();
  });
});

describe('the printed text', () => {
  it('composes characters and tidies spaces', () => {
    expect(normalizeName('  Rahul \t  Kumar\n')).toBe('Rahul Kumar');
    expect(normalizeName('René')).toBe('René');
  });

  it('prints a name, a date or both', () => {
    expect(stripText('  Rahul   Kumar ', '2026-03-07', 'DD-MM-YYYY')).toEqual({
      ok: true,
      value: { name: 'Rahul Kumar', date: '07-03-2026' },
    });
    expect(stripText('', '2026-03-07', 'DD/MM/YYYY')).toEqual({
      ok: true,
      value: { name: '', date: '07/03/2026' },
    });
    expect(stripText('राहुल कुमार', null, 'DD/MM/YYYY')).toEqual({
      ok: true,
      value: { name: 'राहुल कुमार', date: null },
    });
  });

  it('refuses nothing to print, long names, control characters, bad dates and formats', () => {
    const failure = (name: string, day: string | null, format: StripDateFormat = 'DD/MM/YYYY') => {
      const result = stripText(name, day, format);
      return result.ok ? null : result.error.code;
    };
    expect(failure(' ', null)).toBe('INPUT_INVALID');
    expect(failure('A'.repeat(NAME_DATE_STRIP.maxNameLength), null)).toBeNull();
    expect(failure('A'.repeat(NAME_DATE_STRIP.maxNameLength + 1), null)).toBe('INPUT_INVALID');
    expect(failure('Rahul\u0007', null)).toBe('INPUT_INVALID');
    expect(failure('Rahul', '2026-02-30')).toBe('DATE_INVALID');
    expect(failure('Rahul', null, 'YYYY/MM/DD' as StripDateFormat)).toBe('INPUT_INVALID');
  });

  it('tries the name on one line first, then broken at each space', () => {
    expect(lineCandidates({ name: 'A B C', date: '07/03/2026' })).toEqual([
      ['A B C', '07/03/2026'],
      ['A', 'B C', '07/03/2026'],
      ['A B', 'C', '07/03/2026'],
    ]);
    expect(lineCandidates({ name: '', date: '07/03/2026' })).toEqual([['07/03/2026']]);
    expect(lineCandidates({ name: 'Rahul', date: null })).toEqual([['Rahul']]);
  });
});

describe('fitting the text', () => {
  it('finds the largest whole font size and centres the ink', () => {
    // Height decides: 2 × 0.92 f + 0.2 f ≤ 33 gives f = 16 (17 would need 34.7 px).
    expect(
      fitLines(['RAHUL KUMAR', '07/03/2026'], { width: 180, height: 33 }, monospace, 8),
    ).toEqual({
      fontPx: 16,
      lines: [
        // 11 characters are 105.6 px wide, centred in 180; the block is 32.64 px high.
        { text: 'RAHUL KUMAR', x: 37, baseline: 12 },
        { text: '07/03/2026', x: 42, baseline: 30 },
      ],
    });
  });

  it('is null when even the smallest size does not fit', () => {
    expect(fitLines(['RAHUL'], { width: 50, height: 5 }, monospace, 8)).toBeNull();
    expect(placeLines([], 10, { width: 50, height: 50 }, monospace)).toBeNull();
  });

  it('breaks a long name over two lines when that gives larger text', () => {
    const text = { name: 'ANANYA KRISHNAMURTHY SUBRAMANIAN', date: '07/03/2026' };
    // One line: 32 characters limit the size to 9 px; at the second space it reaches 15 px.
    expect(fitStripText(text, { width: 180, height: 60 }, monospace)).toMatchObject({
      fontPx: 15,
      lines: [{ text: 'ANANYA KRISHNAMURTHY' }, { text: 'SUBRAMANIAN' }, { text: '07/03/2026' }],
    });
  });

  it('keeps fewer lines when breaking the name gives no larger text', () => {
    // Every line measures the same, so the width decides and every candidate gets 20 px.
    const sameWidth: MeasureText = (_, fontPx) => ({
      left: 0,
      right: 5 * fontPx,
      ascent: 0.5 * fontPx,
      descent: 0,
    });
    expect(
      fitStripText({ name: 'AB CD', date: null }, { width: 100, height: 300 }, sameWidth),
    ).toMatchObject({ fontPx: 20, lines: [{ text: 'AB CD' }] });
    expect(
      fitStripText({ name: 'AB CD', date: null }, { width: 10, height: 300 }, sameWidth),
    ).toBeNull();
  });

  it('always returns text that fits, at the largest size that does, with its ink centred', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 40 }), { minLength: 1, maxLength: 4 }),
        fc.integer({ min: 10, max: 500 }),
        fc.integer({ min: 10, max: 300 }),
        fc.integer({ min: 0, max: 30 }),
        (lines, width, height, shift) => {
          // Ink that starts `shift` px to the right of the drawing point, as italics and
          // bearings do.
          const measure: MeasureText = (text, fontPx) => ({
            ...monospace(text, fontPx),
            left: -shift,
            right: monospace(text, fontPx).right + shift,
          });
          const box = { width, height };
          const fitted = fitLines(lines, box, measure, 8);
          if (fitted === null) {
            expect(placeLines(lines, 8, box, measure)).toBeNull();
            return;
          }
          expect(fitted.fontPx).toBeGreaterThanOrEqual(8);
          if (fitted.fontPx < Math.floor(height)) {
            expect(placeLines(lines, fitted.fontPx + 1, box, measure)).toBeNull();
          }
          for (const line of fitted.lines) {
            const metrics = measure(line.text, fitted.fontPx);
            const inkLeft = line.x - metrics.left;
            const inkRight = line.x + metrics.right;
            // Positions are rounded to whole pixels.
            expect(inkLeft).toBeGreaterThanOrEqual(-0.5);
            expect(inkRight).toBeLessThanOrEqual(width + 0.5);
            expect(Math.abs(inkLeft - (width - inkRight))).toBeLessThanOrEqual(1);
            expect(line.baseline - metrics.ascent).toBeGreaterThanOrEqual(-0.5);
            expect(line.baseline + metrics.descent).toBeLessThanOrEqual(height + 0.5);
          }
        },
      ),
    );
  });
});

describe('strip geometry', () => {
  it('accepts strip ratios within the limits', () => {
    expect(isValidStripRatio(0.18)).toBe(true);
    expect(isValidStripRatio(NAME_DATE_STRIP.minRatio)).toBe(true);
    expect(isValidStripRatio(NAME_DATE_STRIP.maxRatio)).toBe(true);
    expect(isValidStripRatio(0.05)).toBe(false);
    expect(isValidStripRatio(0.45)).toBe(false);
    expect(isValidStripRatio(Number.NaN)).toBe(false);
  });

  it('splits a fixed height, and adds the strip to a free one', () => {
    expect(stripHeightIn(230, 0.18)).toBe(41);
    expect(stripHeightIn(3, 0.1)).toBe(1);
    expect(heightWithStrip(189, 0.18)).toBe(230);
    expect(heightWithStrip(1, 0.1)).toBe(2);
  });

  it('gives the strip its share of the height, whichever side is known', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 4000 }),
        fc.double({ min: NAME_DATE_STRIP.minRatio, max: NAME_DATE_STRIP.maxRatio, noNaN: true }),
        (photoHeight, ratio) => {
          const height = heightWithStrip(photoHeight, ratio);
          expect(Math.abs((height - photoHeight) / height - ratio)).toBeLessThanOrEqual(1 / height);
          expect(
            Math.abs(stripHeightIn(height, ratio) - (height - photoHeight)),
          ).toBeLessThanOrEqual(1);
        },
      ),
    );
  });

  it('keeps the text away from the edges of the strip', () => {
    expect(stripTextBox(200, 41)).toEqual({ x: 10, y: 5, width: 180, height: 31 });
  });
});
