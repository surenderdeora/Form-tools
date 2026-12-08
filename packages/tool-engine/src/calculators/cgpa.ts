/**
 * CGPA to percentage (AGENTS.md §5): percentage = multiplier × CGPA + offset, with the formula
 * people choose, because universities and boards convert in different ways. The engine has no
 * default formula; the page shows one only when an official source names it.
 *
 * The arithmetic is exact. Every number is read as the decimal people typed (its shortest
 * representation, at most CGPA_LIMITS.maxDecimals places) and computed in whole units, so the
 * result is rounded half up to two places from the true value: 7.05 × 9.5 is 66.975 and gives
 * 66.98, where binary floating point would give 66.97.
 */
import { CGPA_LIMITS } from '@formtools/shared/constants';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Err, type Result } from '@formtools/shared/result';
import {
  CGPA_FORMULA_IDS,
  CGPA_FORMULAS,
  type CgpaFormula,
  type CgpaFormulaId,
} from '@formtools/shared/tools';

/** CGPAs, multipliers and offsets in these units are whole numbers (ten-thousandths). */
const UNIT = 10 ** CGPA_LIMITS.maxDecimals;
/** A product of two such numbers: one percent is this many units. */
const PERCENT = UNIT * UNIT;
/** A hundredth of a percent, the precision of the result. */
const HUNDREDTH = PERCENT / 100;
/** A hundredth of a CGPA, the precision of the range shown in CGPA_OUT_OF_RANGE. */
const CGPA_HUNDREDTH = UNIT / 100;

export type CgpaJob =
  | { readonly cgpa: number; readonly formula: Exclude<CgpaFormulaId, 'custom'> }
  | {
      readonly cgpa: number;
      readonly formula: 'custom';
      readonly multiplier: number;
      readonly offset: number;
    };

export interface CgpaPercentage {
  /** Rounded half up to two decimal places. */
  readonly percentage: number;
  /** True when the exact value has more than two decimal places. */
  readonly rounded: boolean;
}

/** Which input an INPUT_INVALID is about, so the form can mark it. */
export type CgpaField = 'cgpa' | 'formula' | 'multiplier' | 'offset';

/** ⌊a / b⌋ for safe integers with b > 0, exactly. */
function floorDiv(a: number, b: number): number {
  return (a - (((a % b) + b) % b)) / b;
}

/** ⌈a / b⌉ for safe integers with b > 0, exactly. */
function ceilDiv(a: number, b: number): number {
  return floorDiv(a + b - 1, b);
}

/**
 * The number in UNITs, read from its shortest decimal form, or null when it is not finite, is
 * written with an exponent, or has more than CGPA_LIMITS.maxDecimals decimal places.
 */
export function toUnits(value: number): number | null {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/u.exec(String(value));
  if (match === null) return null;
  const [, sign, whole = '', fraction = ''] = match;
  if (fraction.length > CGPA_LIMITS.maxDecimals) return null;
  const units = Number(whole) * UNIT + Number(fraction.padEnd(CGPA_LIMITS.maxDecimals, '0'));
  return sign === '-' ? -units : units;
}

function invalid(field: CgpaField): Err<AppError> {
  return err(new AppError('INPUT_INVALID', { field }));
}

interface UnitFormula {
  readonly multiplier: number;
  readonly offset: number;
}

/** The chosen formula in UNITs; INPUT_INVALID names the number that is unusable. */
function readFormula(job: CgpaJob): Result<UnitFormula, AppError> {
  if (!CGPA_FORMULA_IDS.includes(job.formula)) return invalid('formula');
  const formula: CgpaFormula = job.formula === 'custom' ? job : CGPA_FORMULAS[job.formula];
  const multiplier = toUnits(formula.multiplier);
  if (multiplier === null || multiplier <= 0 || multiplier > CGPA_LIMITS.maxMultiplier * UNIT) {
    return invalid('multiplier');
  }
  const offset = toUnits(formula.offset);
  if (offset === null || Math.abs(offset) > CGPA_LIMITS.maxOffset * UNIT) return invalid('offset');
  return ok({ multiplier, offset });
}

interface CgpaRange {
  /** Every CGPA from `low` to `high` (UNITs) gives 0–100 % and lies within 0–maxCgpa. */
  readonly low: number;
  readonly high: number;
  /** The same range in hundredths, rounded inwards, as the error message shows it. */
  readonly shownLow: number;
  readonly shownHigh: number;
}

/** The CGPAs the formula turns into a percentage; null when no two-decimal CGPA works. */
function rangeOf(formula: UnitFormula): CgpaRange | null {
  const { multiplier, offset } = formula;
  // 0 ≤ multiplier × cgpa + offset × UNIT ≤ 100 × PERCENT, and 0 ≤ cgpa ≤ maxCgpa.
  const low = Math.max(0, ceilDiv(-offset * UNIT, multiplier));
  const high = Math.min(
    CGPA_LIMITS.maxCgpa * UNIT,
    floorDiv(100 * PERCENT - offset * UNIT, multiplier),
  );
  const shownLow = ceilDiv(low, CGPA_HUNDREDTH);
  const shownHigh = floorDiv(high, CGPA_HUNDREDTH);
  return shownLow <= shownHigh ? { low, high, shownLow, shownHigh } : null;
}

/**
 * The percentage for a CGPA. INPUT_INVALID (with the field) for an unknown formula, a custom
 * multiplier outside (0, maxMultiplier], an offset beyond ±maxOffset, a custom formula that turns
 * no CGPA into 0–100 %, or numbers that are not finite or have too many decimal places;
 * CGPA_OUT_OF_RANGE (with `min` and `max`) for a CGPA the formula cannot convert.
 */
export function cgpaToPercentage(job: CgpaJob): Result<CgpaPercentage, AppError> {
  const formula = readFormula(job);
  if (!formula.ok) return formula;
  const range = rangeOf(formula.value);
  if (range === null) return invalid('formula');
  const cgpa = toUnits(job.cgpa);
  if (cgpa === null) return invalid('cgpa');
  if (cgpa < range.low || cgpa > range.high) {
    return err(
      new AppError('CGPA_OUT_OF_RANGE', {
        min: range.shownLow / 100,
        max: range.shownHigh / 100,
      }),
    );
  }
  const exact = formula.value.multiplier * cgpa + formula.value.offset * UNIT;
  return ok({
    percentage: floorDiv(exact + HUNDREDTH / 2, HUNDREDTH) / 100,
    rounded: exact % HUNDREDTH !== 0,
  });
}
