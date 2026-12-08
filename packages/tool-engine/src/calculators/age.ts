/**
 * Exact age on a date (AGENTS.md §5, §7): the whole years, months and days from a date of birth to
 * an "as on" date, the way eligibility rules count them. Both dates are calendar days, so this is
 * integer arithmetic in the Gregorian calendar with no time zones involved.
 *
 * Month ends follow one rule: when a month is too short for the day of birth, the anniversary in
 * that month is its last day. Someone born on 31 January completes a month on 28 February (29 in
 * leap years), and someone born on 29 February completes a year on 28 February when the year has
 * no 29 February. Every anniversary is counted from the date of birth itself, so the 31st returns
 * in the months that have one. Each day after the date of birth then adds exactly one step to the
 * age: one more day, or one more whole month with the days back at zero.
 *
 * The result is the calendar age only. Age relaxations for categories are never applied: they
 * depend on the notification (AGENTS.md §7).
 */
import { AGE_CALCULATOR } from '@formtools/shared/constants';
import { formatDayKey, parseDayKey, type CalendarDate, type DayKey } from '@formtools/shared/dates';
import { AppError } from '@formtools/shared/errors';
import { err, ok, type Result } from '@formtools/shared/result';

const MS_PER_DAY = 86_400_000;
const MONTHS_PER_YEAR = 12;
const DAYS_PER_WEEK = 7;

export interface Age {
  readonly years: number;
  /** Whole months after the last birthday, 0–11. */
  readonly months: number;
  /** Days after the last whole month, 0–30. */
  readonly days: number;
  /** The age in whole months, years included; `days` are left over. */
  readonly totalMonths: number;
  /** Days from the date of birth to the "as on" date. */
  readonly totalDays: number;
  /** `totalDays` as whole weeks and the days left over (0–6). */
  readonly totalWeeks: number;
  readonly weekRemainderDays: number;
  /** The first birthday after the "as on" date (the age then is `years + 1`). */
  readonly nextBirthday: DayKey;
  /** Days from the "as on" date to the next birthday, 1–366. */
  readonly daysToNextBirthday: number;
}

/** Which date an error is about, so the form can mark the right field. */
export type AgeField = 'birth' | 'asOn';

function dayNumber(date: CalendarDate): number {
  return Date.UTC(date.year, date.month - 1, date.day) / MS_PER_DAY;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The anniversary `months` whole months after `birth` (0 or more): the same day of the month, or
 * the month's last day when the month is too short for it.
 */
export function monthsAfter(birth: CalendarDate, months: number): CalendarDate {
  const index = birth.month - 1 + months;
  const year = birth.year + Math.floor(index / MONTHS_PER_YEAR);
  const month = (index % MONTHS_PER_YEAR) + 1;
  return { year, month, day: Math.min(birth.day, daysInMonth(year, month)) };
}

/** A real calendar day inside the range the calculator accepts. */
function readDay(value: DayKey, field: AgeField): Result<CalendarDate, AppError> {
  const date = parseDayKey(value);
  const inRange = value >= AGE_CALCULATOR.minDay && value <= AGE_CALCULATOR.maxDay;
  return date !== null && inRange ? ok(date) : err(new AppError('DATE_INVALID', { field }));
}

/**
 * The age on `asOn` of someone born on `birth`, both `YYYY-MM-DD`. DATE_INVALID (with the field)
 * for a date that does not exist or lies outside AGE_CALCULATOR; DATE_ORDER_INVALID when the
 * "as on" date comes before the date of birth. The two dates may be the same day.
 */
export function ageOn(birth: DayKey, asOn: DayKey): Result<Age, AppError> {
  const born = readDay(birth, 'birth');
  if (!born.ok) return born;
  const on = readDay(asOn, 'asOn');
  if (!on.ok) return on;
  const start = born.value;
  const end = on.value;
  const totalDays = dayNumber(end) - dayNumber(start);
  if (totalDays < 0) return err(new AppError('DATE_ORDER_INVALID'));

  // The anniversary in the month of `end` decides whether that month is complete yet.
  const monthsToEndMonth = (end.year - start.year) * MONTHS_PER_YEAR + (end.month - start.month);
  const totalMonths =
    monthsAfter(start, monthsToEndMonth).day <= end.day ? monthsToEndMonth : monthsToEndMonth - 1;
  const years = Math.floor(totalMonths / MONTHS_PER_YEAR);
  const nextBirthday = monthsAfter(start, (years + 1) * MONTHS_PER_YEAR);
  return ok({
    years,
    months: totalMonths % MONTHS_PER_YEAR,
    days: dayNumber(end) - dayNumber(monthsAfter(start, totalMonths)),
    totalMonths,
    totalDays,
    totalWeeks: Math.floor(totalDays / DAYS_PER_WEEK),
    weekRemainderDays: totalDays % DAYS_PER_WEEK,
    nextBirthday: formatDayKey(nextBirthday),
    daysToNextBirthday: dayNumber(nextBirthday) - dayNumber(end),
  });
}
