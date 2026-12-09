/**
 * Dates and time zones (AGENTS.md §4). Everything is stored in UTC; reports group by calendar
 * days in the admin time zone (default Asia/Kolkata). Implemented with Intl only.
 */
import { DEFAULT_TIME_ZONE } from './constants';
import { LOCALE_META, type Locale } from './i18n/index';

/** A calendar day, `YYYY-MM-DD`. */
export type DayKey = string;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Parses `YYYY-MM-DD`, rejecting impossible dates such as 2025-02-30. */
export function parseDayKey(value: string): CalendarDate | null {
  const match = DAY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatDayKey(date: CalendarDate): DayKey {
  return `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

/**
 * A calendar day for readers, such as "7 December 2026" or "7 दिसंबर 2026". The day is formatted
 * in UTC, so it never shifts with the server's or visitor's time zone. Null for an invalid day.
 */
export function formatDisplayDay(day: DayKey, locale: Locale): string | null {
  const date = parseDayKey(day);
  if (date === null) return null;
  return new Intl.DateTimeFormat(LOCALE_META[locale].intlLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

function partsIn(instant: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const result: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') result[part.type] = Number(part.value);
  }
  return result;
}

/** Minutes to add to UTC to get local time in `timeZone` at `instant` (Kolkata: +330). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = partsIn(instant, timeZone);
  const localAsUtc = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const wholeSeconds = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((localAsUtc - wholeSeconds) / 60_000);
}

/** Calendar day of `instant` in `timeZone`. */
export function dayKeyOf(instant: Date, timeZone: string = DEFAULT_TIME_ZONE): DayKey {
  const parts = partsIn(instant, timeZone);
  return formatDayKey({ year: parts.year ?? 1970, month: parts.month ?? 1, day: parts.day ?? 1 });
}

/**
 * Calendar day of `instant` on the device's own clock: "today" where people are, for dates they
 * print on their own files. Reports use `dayKeyOf` with the admin time zone instead.
 */
export function localDayKey(instant: Date = new Date()): DayKey {
  return formatDayKey({
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    day: instant.getDate(),
  });
}

/** UTC instant at which `day` begins in `timeZone` (handles DST transitions). */
export function startOfDayUtc(day: DayKey, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const date = parseDayKey(day);
  if (date === null) throw new RangeError(`Invalid day: ${day}`);
  const naive = Date.UTC(date.year, date.month - 1, date.day);
  const firstOffset = timeZoneOffsetMinutes(new Date(naive), timeZone);
  let candidate = naive - firstOffset * 60_000;
  const secondOffset = timeZoneOffsetMinutes(new Date(candidate), timeZone);
  if (secondOffset !== firstOffset) candidate = naive - secondOffset * 60_000;
  return new Date(candidate);
}

export function addDays(day: DayKey, amount: number): DayKey {
  const date = parseDayKey(day);
  if (date === null) throw new RangeError(`Invalid day: ${day}`);
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day) + amount * MS_PER_DAY);
  return formatDayKey({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

/** Inclusive number of days between two day keys. */
export function daysBetweenInclusive(from: DayKey, to: DayKey): number {
  const a = parseDayKey(from);
  const b = parseDayKey(to);
  if (a === null || b === null) throw new RangeError('Invalid day range');
  const diff =
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / MS_PER_DAY;
  return diff + 1;
}

export const DATE_PRESETS = ['today', 'yesterday', '7d', '30d', '90d', '12m', 'custom'] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const COMPARE_MODES = ['none', 'previous-period', 'previous-year'] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

export interface DayRange {
  readonly from: DayKey;
  readonly to: DayKey;
}

/** Resolves a report date preset to an inclusive day range in `timeZone`. */
export function resolveDatePreset(
  preset: Exclude<DatePreset, 'custom'>,
  now: Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): DayRange {
  const today = dayKeyOf(now, timeZone);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const yesterday = addDays(today, -1);
      return { from: yesterday, to: yesterday };
    }
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case '12m':
      return { from: addDays(today, -364), to: today };
  }
}

/** The comparison range for a report range, or null when comparison is off. */
export function comparisonRange(range: DayRange, mode: CompareMode): DayRange | null {
  switch (mode) {
    case 'none':
      return null;
    case 'previous-period': {
      const length = daysBetweenInclusive(range.from, range.to);
      return { from: addDays(range.from, -length), to: addDays(range.from, -1) };
    }
    case 'previous-year':
      return { from: shiftYears(range.from, -1), to: shiftYears(range.to, -1) };
  }
}

function shiftYears(day: DayKey, years: number): DayKey {
  const date = parseDayKey(day);
  if (date === null) throw new RangeError(`Invalid day: ${day}`);
  const targetYear = date.year + years;
  const lastDay = new Date(Date.UTC(targetYear, date.month, 0)).getUTCDate();
  return formatDayKey({ year: targetYear, month: date.month, day: Math.min(date.day, lastDay) });
}

/** UTC half-open interval [start, end) covering a day range in `timeZone`. */
export function dayRangeToUtc(
  range: DayRange,
  timeZone: string = DEFAULT_TIME_ZONE,
): {
  readonly start: Date;
  readonly end: Date;
} {
  return {
    start: startOfDayUtc(range.from, timeZone),
    end: startOfDayUtc(addDays(range.to, 1), timeZone),
  };
}
