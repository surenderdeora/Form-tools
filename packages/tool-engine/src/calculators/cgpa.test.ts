import { CGPA_LIMITS } from '@formtools/shared/constants';
import { CGPA_FORMULAS } from '@formtools/shared/tools';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cgpaToPercentage, toUnits, type CgpaJob } from './cgpa';

const UNIT = 10 ** CGPA_LIMITS.maxDecimals;

function percentage(job: CgpaJob): number {
  const result = cgpaToPercentage(job);
  if (!result.ok) throw result.error;
  return result.value.percentage;
}

/** The error code and details of a job that must fail. */
function failure(job: CgpaJob): [string, unknown] {
  const result = cgpaToPercentage(job);
  if (result.ok) throw new Error(`Converted ${JSON.stringify(job)} to ${result.value.percentage}`);
  return [result.error.code, result.error.details];
}

function custom(cgpa: number, multiplier: number, offset: number): CgpaJob {
  return { cgpa, formula: 'custom', multiplier, offset };
}

/** A number with at most four decimal places, as people type it. */
function decimal(units: number): number {
  return units / UNIT;
}

/**
 * The expected result from BigInt arithmetic on the same decimals: null when the percentage is
 * outside 0–100, otherwise rounded half up to hundredths.
 */
function oracle(cgpa: number, multiplier: number, offset: number): number | null {
  const exact = BigInt(multiplier) * BigInt(cgpa) + BigInt(offset) * BigInt(UNIT);
  const hundredPercent = 100n * BigInt(UNIT) * BigInt(UNIT);
  if (exact < 0n || exact > hundredPercent) return null;
  const hundredth = BigInt(UNIT * UNIT) / 100n;
  return Number((exact + hundredth / 2n) / hundredth) / 100;
}

const multiplierUnits = fc.integer({ min: 1, max: CGPA_LIMITS.maxMultiplier * UNIT });
const offsetUnits = fc.integer({
  min: -CGPA_LIMITS.maxOffset * UNIT,
  max: CGPA_LIMITS.maxOffset * UNIT,
});
const cgpaUnits = fc.integer({ min: 0, max: CGPA_LIMITS.maxCgpa * UNIT });

describe('CGPA to percentage', () => {
  it('applies the fixed formulas', () => {
    expect(cgpaToPercentage({ cgpa: 8.2, formula: 'multiply-9-5' })).toEqual({
      ok: true,
      value: { percentage: 77.9, rounded: false },
    });
    expect(cgpaToPercentage({ cgpa: 7.35, formula: 'multiply-9-5' })).toEqual({
      ok: true,
      value: { percentage: 69.83, rounded: true },
    });
    expect(percentage({ cgpa: 10, formula: 'multiply-9-5' })).toBe(95);
    expect(percentage({ cgpa: 0, formula: 'multiply-9-5' })).toBe(0);
    expect(percentage({ cgpa: 8.75, formula: 'multiply-10' })).toBe(87.5);
    expect(percentage({ cgpa: 6.666, formula: 'multiply-10' })).toBe(66.66);
    expect(percentage({ cgpa: 8.25, formula: 'subtract-0-75-multiply-10' })).toBe(75);
    expect(percentage({ cgpa: 0.75, formula: 'subtract-0-75-multiply-10' })).toBe(0);
    expect(percentage({ cgpa: 10, formula: 'subtract-0-75-multiply-10' })).toBe(92.5);
  });

  it('rounds the exact value half up, where floating point would round down', () => {
    // Each exact value ends in 5 at the third decimal place, and the binary product falls just
    // short of it (7.05 × 9.5 × 100 = 6697.4999…), so rounding floating point loses a hundredth.
    const cases: [number, number][] = [
      [7.05, 66.98],
      [8.11, 77.05],
      [5.31, 50.45],
      [6.43, 61.09],
      [8.19, 77.81],
    ];
    for (const [cgpa, expected] of cases) {
      expect(cgpaToPercentage({ cgpa, formula: 'multiply-9-5' }), `${cgpa}`).toEqual({
        ok: true,
        value: { percentage: expected, rounded: true },
      });
    }
  });

  it('uses the numbers of a custom formula', () => {
    expect(percentage(custom(8, 7.1, 11))).toBe(67.8);
    expect(percentage(custom(10, 7.1, 11))).toBe(82);
    expect(percentage(custom(3.2, 25, 0))).toBe(80);
    expect(percentage(custom(8.3333, 12, 0))).toBe(100);
    expect(percentage(custom(7.5, 20, -100))).toBe(50);
  });

  it('names the CGPAs a formula can convert when the CGPA is outside them', () => {
    const outOfRange = (job: CgpaJob, min: number, max: number) => {
      expect(failure(job), JSON.stringify(job)).toEqual(['CGPA_OUT_OF_RANGE', { min, max }]);
    };
    outOfRange({ cgpa: 0.74, formula: 'subtract-0-75-multiply-10' }, 0.75, 10);
    outOfRange({ cgpa: 10.01, formula: 'multiply-9-5' }, 0, 10);
    outOfRange({ cgpa: 85, formula: 'multiply-10' }, 0, 10);
    outOfRange({ cgpa: -1, formula: 'multiply-10' }, 0, 10);
    outOfRange(custom(4.5, 25, 0), 0, 4);
    outOfRange(custom(9, 12, 0), 0, 8.33);
    outOfRange(custom(2, 20, -100), 5, 10);
  });

  it('refuses unusable numbers, naming the field', () => {
    const invalid = (job: CgpaJob, field: string) => {
      expect(failure(job), JSON.stringify(job)).toEqual(['INPUT_INVALID', { field }]);
    };
    const unknownFormula: unknown = JSON.parse('{ "cgpa": 8, "formula": "multiply-11" }');
    invalid(unknownFormula as CgpaJob, 'formula');
    for (const multiplier of [0, -9.5, 100.0001, 9.55555, Number.NaN, Number.POSITIVE_INFINITY]) {
      invalid(custom(8, multiplier, 0), 'multiplier');
    }
    for (const offset of [100.5, -100.0001, 1.23456, Number.NaN]) {
      invalid(custom(8, 9.5, offset), 'offset');
    }
    // No CGPA from 0 to 10 gives 0–100 % with these formulas.
    invalid(custom(8, 1, -100), 'formula');
    invalid(custom(8, 5, -60), 'formula');
    for (const cgpa of [Number.NaN, Number.POSITIVE_INFINITY, 8.12345, 1e-7]) {
      invalid({ cgpa, formula: 'multiply-9-5' }, 'cgpa');
    }
  });

  it('reads numbers as the decimals people type', () => {
    expect(toUnits(9.5)).toBe(95_000);
    expect(toUnits(-7.5)).toBe(-75_000);
    expect(toUnits(0.0001)).toBe(1);
    expect(toUnits(-0)).toBe(0);
    expect(toUnits(100)).toBe(1_000_000);
    expect(toUnits(0.00001)).toBeNull();
    expect(toUnits(1e21)).toBeNull();
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), (units) => {
        return toUnits(decimal(units)) === units;
      }),
    );
  });

  it('keeps the fixed formulas within the limits a custom formula has', () => {
    for (const formula of Object.values(CGPA_FORMULAS)) {
      expect(toUnits(formula.multiplier)).not.toBeNull();
      expect(toUnits(formula.offset)).not.toBeNull();
      expect(formula.multiplier).toBeGreaterThan(0);
      expect(formula.multiplier).toBeLessThanOrEqual(CGPA_LIMITS.maxMultiplier);
      expect(Math.abs(formula.offset)).toBeLessThanOrEqual(CGPA_LIMITS.maxOffset);
    }
  });

  it('property: matches exact decimal arithmetic, or explains why it cannot', () => {
    fc.assert(
      fc.property(multiplierUnits, offsetUnits, cgpaUnits, (multiplier, offset, cgpa) => {
        const result = cgpaToPercentage(
          custom(decimal(cgpa), decimal(multiplier), decimal(offset)),
        );
        const expected = oracle(cgpa, multiplier, offset);
        if (result.ok) {
          const exactValue = (multiplier * cgpa) / UNIT ** 2 + offset / UNIT;
          return (
            result.value.percentage === expected &&
            Math.abs(result.value.percentage - exactValue) <= 0.005 + 1e-9
          );
        }
        // The CGPA is outside what the formula converts, or no CGPA works at all.
        return (
          expected === null &&
          (result.error.code === 'CGPA_OUT_OF_RANGE' ||
            (result.error.code === 'INPUT_INVALID' && result.error.details?.field === 'formula'))
        );
      }),
    );
  });

  it('property: the CGPAs named in the error are converted, and a hundredth beyond is not', () => {
    fc.assert(
      fc.property(multiplierUnits, offsetUnits, (multiplier, offset) => {
        const probe = cgpaToPercentage(custom(-1, decimal(multiplier), decimal(offset)));
        if (probe.ok) return false;
        if (probe.error.code === 'INPUT_INVALID') return true;
        const min = probe.error.details?.min;
        const max = probe.error.details?.max;
        if (typeof min !== 'number' || typeof max !== 'number') return false;
        const at = (cgpa: number) =>
          cgpaToPercentage(custom(cgpa, decimal(multiplier), decimal(offset))).ok;
        const below = Math.round(min * 100 - 1) / 100;
        const above = Math.round(max * 100 + 1) / 100;
        return at(min) && at(max) && !at(below) && !at(above);
      }),
    );
  });

  it('property: a higher CGPA never gives a lower percentage', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...(Object.keys(CGPA_FORMULAS) as (keyof typeof CGPA_FORMULAS)[])),
        cgpaUnits,
        cgpaUnits,
        (formula, a, b) => {
          const low = cgpaToPercentage({ cgpa: decimal(Math.min(a, b)), formula });
          const high = cgpaToPercentage({ cgpa: decimal(Math.max(a, b)), formula });
          return !low.ok || !high.ok || low.value.percentage <= high.value.percentage;
        },
      ),
    );
  });
});
