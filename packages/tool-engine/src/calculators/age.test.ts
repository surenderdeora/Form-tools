import { AGE_CALCULATOR } from '@formtools/shared/constants';
import { addDays, formatDayKey, parseDayKey, type CalendarDate } from '@formtools/shared/dates';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ageOn, monthsAfter, type Age } from './age';

const MS_PER_DAY = 86_400_000;

function dayNumber(day: string): number {
  const date = parseDayKey(day);
  if (date === null) throw new RangeError(day);
  return Date.UTC(date.year, date.month - 1, date.day) / MS_PER_DAY;
}

function dayFromNumber(value: number): string {
  const date = new Date(value * MS_PER_DAY);
  return formatDayKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

function calendar(day: string): CalendarDate {
  const date = parseDayKey(day);
  if (date === null) throw new RangeError(day);
  return date;
}

function age(birth: string, asOn: string): Age {
  const result = ageOn(birth, asOn);
  if (!result.ok) throw result.error;
  return result.value;
}

const FIRST = dayNumber(AGE_CALCULATOR.minDay);
const LAST = dayNumber(AGE_CALCULATOR.maxDay);

/** A date of birth and an "as on" date on or after it, both inside the accepted range. */
const datePair = fc
  .tuple(fc.integer({ min: FIRST, max: LAST }), fc.integer({ min: FIRST, max: LAST }))
  .map(([a, b]) => [dayFromNumber(Math.min(a, b)), dayFromNumber(Math.max(a, b))] as const);

/** Dates of birth on the days that some months lack, where the month-end rule matters. */
const monthEndPair = fc
  .tuple(
    fc.integer({ min: 1900, max: 2099 }),
    fc.integer({ min: 1, max: 12 }),
    fc.constantFrom(29, 30, 31),
    fc.integer({ min: 0, max: 200 * 12 }),
    fc.integer({ min: -3, max: 3 }),
  )
  .filter(([year, month, day]) => parseDayKey(formatDayKey({ year, month, day })) !== null)
  .map(([year, month, day, months, shift]) => {
    const birth = formatDayKey({ year, month, day });
    const asOn = addDays(formatDayKey(monthsAfter({ year, month, day }, months)), shift);
    return [birth, asOn] as const;
  })
  .filter(([birth, asOn]) => asOn >= birth && asOn <= AGE_CALCULATOR.maxDay);

describe('age on a date', () => {
  it('counts years, months and days the way eligibility rules do', () => {
    expect(age('2000-08-15', '2026-08-01')).toEqual({
      years: 25,
      months: 11,
      days: 17,
      totalMonths: 311,
      totalDays: 9482,
      totalWeeks: 1354,
      weekRemainderDays: 4,
      nextBirthday: '2026-08-15',
      daysToNextBirthday: 14,
    });
    expect(age('2000-08-15', '2026-08-15')).toMatchObject({
      years: 26,
      months: 0,
      days: 0,
      nextBirthday: '2027-08-15',
      daysToNextBirthday: 365,
    });
    expect(age('2010-05-20', '2010-05-20')).toEqual({
      years: 0,
      months: 0,
      days: 0,
      totalMonths: 0,
      totalDays: 0,
      totalWeeks: 0,
      weekRemainderDays: 0,
      nextBirthday: '2011-05-20',
      daysToNextBirthday: 365,
    });
  });

  it('puts an anniversary on the last day of a month that is too short', () => {
    const cases: [string, string, number, number, number][] = [
      ['2000-01-31', '2026-02-27', 26, 0, 27],
      ['2000-01-31', '2026-02-28', 26, 1, 0],
      ['2000-01-31', '2026-03-01', 26, 1, 1],
      ['2000-01-31', '2026-03-30', 26, 1, 30],
      ['2000-01-31', '2026-03-31', 26, 2, 0],
      ['2000-01-31', '2024-02-28', 24, 0, 28],
      ['2000-01-31', '2024-02-29', 24, 1, 0],
      ['2000-03-31', '2026-04-30', 26, 1, 0],
      ['2000-01-30', '2026-02-28', 26, 1, 0],
    ];
    for (const [birth, asOn, years, months, days] of cases) {
      expect(age(birth, asOn), `${birth} → ${asOn}`).toMatchObject({ years, months, days });
    }
  });

  it('gives people born on 29 February a birthday on 28 February in other years', () => {
    expect(age('2004-02-29', '2025-02-27')).toMatchObject({ years: 20, months: 11, days: 29 });
    expect(age('2004-02-29', '2025-02-28')).toMatchObject({
      years: 21,
      months: 0,
      days: 0,
      totalDays: 7670,
      nextBirthday: '2026-02-28',
      daysToNextBirthday: 365,
    });
    expect(age('2004-02-29', '2025-03-01')).toMatchObject({
      years: 21,
      months: 0,
      days: 1,
      nextBirthday: '2026-02-28',
      daysToNextBirthday: 364,
    });
    expect(age('2004-02-29', '2024-02-29')).toMatchObject({ years: 20, months: 0, days: 0 });
    expect(age('2004-02-29', '2027-03-01')).toMatchObject({
      nextBirthday: '2028-02-29',
      daysToNextBirthday: 365,
    });
  });

  it('follows the century rule for leap years', () => {
    // 2100 and 1900 have no 29 February; 2000 has one.
    expect(age('2000-02-29', '2100-02-28')).toMatchObject({
      years: 100,
      months: 0,
      days: 0,
      totalDays: 36_524,
    });
    expect(age('1900-02-28', '1904-02-29')).toMatchObject({
      years: 4,
      months: 0,
      days: 1,
      totalDays: 1461,
    });
  });

  it('refuses dates that do not exist or lie outside the range, naming the field', () => {
    const invalid = ['2025-02-29', '2025-02-30', '2025-13-01', '2025-00-10', '2025-1-01', ''];
    const outside = ['1899-12-31', '2101-01-01', 'abcd-ef-gh'];
    for (const day of [...invalid, ...outside]) {
      expect(ageOn(day, '2026-01-01'), day).toMatchObject({
        ok: false,
        error: { code: 'DATE_INVALID', details: { field: 'birth' } },
      });
      expect(ageOn('2000-01-01', day), day).toMatchObject({
        ok: false,
        error: { code: 'DATE_INVALID', details: { field: 'asOn' } },
      });
    }
    expect(ageOn(AGE_CALCULATOR.minDay, AGE_CALCULATOR.maxDay)).toMatchObject({
      ok: true,
      value: { years: 200, months: 11, days: 30 },
    });
  });

  it('refuses an "as on" date before the date of birth', () => {
    expect(ageOn('2000-08-15', '2000-08-14')).toMatchObject({
      ok: false,
      error: { code: 'DATE_ORDER_INVALID' },
    });
    // The date of birth is checked first.
    expect(ageOn('2000-02-30', '1999-01-01')).toMatchObject({
      ok: false,
      error: { code: 'DATE_INVALID', details: { field: 'birth' } },
    });
  });

  it('property: the age added to the date of birth gives the "as on" date, and no more fits', () => {
    fc.assert(
      fc.property(fc.oneof(datePair, monthEndPair), ([birth, asOn]) => {
        const result = age(birth, asOn);
        const anchor = formatDayKey(monthsAfter(calendar(birth), result.totalMonths));
        const next = formatDayKey(monthsAfter(calendar(birth), result.totalMonths + 1));
        return (
          result.years * 12 + result.months === result.totalMonths &&
          result.months >= 0 &&
          result.months <= 11 &&
          result.days >= 0 &&
          result.days <= 30 &&
          addDays(anchor, result.days) === asOn &&
          next > asOn
        );
      }),
    );
  });

  it('property: whole years are the birthdays passed, a short February ending on the 28th', () => {
    fc.assert(
      fc.property(fc.oneof(datePair, monthEndPair), ([birth, asOn]) => {
        const born = calendar(birth);
        const on = calendar(asOn);
        const lastDay = new Date(Date.UTC(on.year, born.month, 0)).getUTCDate();
        const birthdayThisYear = { month: born.month, day: Math.min(born.day, lastDay) };
        const passed =
          on.month > birthdayThisYear.month ||
          (on.month === birthdayThisYear.month && on.day >= birthdayThisYear.day);
        return age(birth, asOn).years === on.year - born.year - (passed ? 0 : 1);
      }),
    );
  });

  it('property: each day adds one day, or one whole month with the days back at zero', () => {
    fc.assert(
      fc.property(fc.oneof(datePair, monthEndPair), ([birth, asOn]) => {
        fc.pre(asOn < AGE_CALCULATOR.maxDay);
        const today = age(birth, asOn);
        const tomorrow = age(birth, addDays(asOn, 1));
        const oneMoreDay =
          tomorrow.totalMonths === today.totalMonths && tomorrow.days === today.days + 1;
        const oneMoreMonth = tomorrow.totalMonths === today.totalMonths + 1 && tomorrow.days === 0;
        return oneMoreDay || oneMoreMonth;
      }),
    );
  });

  it('property: totals, weeks and the next birthday agree with the days in between', () => {
    fc.assert(
      fc.property(fc.oneof(datePair, monthEndPair), ([birth, asOn]) => {
        const result = age(birth, asOn);
        const nextBirthday = formatDayKey(monthsAfter(calendar(birth), (result.years + 1) * 12));
        return (
          result.totalDays === dayNumber(asOn) - dayNumber(birth) &&
          result.totalWeeks * 7 + result.weekRemainderDays === result.totalDays &&
          result.weekRemainderDays >= 0 &&
          result.weekRemainderDays <= 6 &&
          result.nextBirthday === nextBirthday &&
          result.daysToNextBirthday === dayNumber(nextBirthday) - dayNumber(asOn) &&
          result.daysToNextBirthday >= 1 &&
          result.daysToNextBirthday <= 366
        );
      }),
    );
  });
});
