/**
 * Age calculator (AGENTS.md §5, §7, ADR-0069): the exact age in years, months and days on an
 * "as on" date, from the engine's `ageOn`. The date of birth is personal, so it stays in the
 * page and never reaches the address; the "as on" date is a setting a link can carry, as forms
 * with an age limit state it.
 */
import { AGE_CALCULATOR } from '@formtools/shared/constants';
import { parseDayKey, type DayKey } from '@formtools/shared/dates';
import { ageOn, type Age } from '@formtools/tool-engine/calculators/age';
import type { FieldProblem, FieldSpecs, FieldValues } from './fields';
import type { WorkspaceText } from './text';

export const AGE_FIELDS = {
  asOn: { kind: 'date', param: 'on', min: AGE_CALCULATOR.minDay, max: AGE_CALCULATOR.maxDay },
} as const satisfies FieldSpecs;

export type AgeSettings = FieldValues<typeof AGE_FIELDS>;

/** The "as on" date starts empty, which means today. */
export const AGE_DEFAULTS: AgeSettings = { asOn: '' };

/** The two dates people enter. */
export type AgeField = 'birth' | 'asOn';

export interface AgeDraft {
  /** The date of birth as the date input gives it (`YYYY-MM-DD`, or empty). */
  readonly birth: string;
  readonly settings: AgeSettings;
  /** The device's calendar day, used while the "as on" date is empty. */
  readonly today: DayKey;
  /** The date people changed last, where a date of birth after the "as on" date is shown. */
  readonly changedLast: AgeField;
}

export type AgeProblems = Partial<Record<AgeField, FieldProblem>>;

export interface AgeResult {
  readonly age: Age;
  readonly asOn: DayKey;
  /** The "as on" date is today because the field is empty. */
  readonly today: boolean;
}

export type AgePlan =
  | { readonly ok: true; readonly result: AgeResult | null }
  | { readonly ok: false; readonly problems: AgeProblems };

/** The age once a date of birth is entered; the engine's error is shown at the date it is about. */
export function planAge(draft: AgeDraft): AgePlan {
  if (draft.birth === '' || draft.today === '') return { ok: true, result: null };
  const today = draft.settings.asOn === '';
  const asOn = today ? draft.today : draft.settings.asOn;
  const age = ageOn(draft.birth, asOn);
  if (age.ok) return { ok: true, result: { age: age.value, asOn, today } };
  const { error } = age;
  // A birth after today is the date of birth's mistake. Between two dates people entered, either
  // can be wrong, and the one just changed is where they are looking: people who open a link
  // with the "as on" date change the date of birth last.
  const field: AgeField =
    error.code === 'DATE_ORDER_INVALID'
      ? today
        ? 'birth'
        : draft.changedLast
      : error.details?.field === 'asOn'
        ? 'asOn'
        : 'birth';
  return { ok: false, problems: { [field]: { kind: 'error', error } } };
}

/** A calendar day for readers in the page's language ("7 December 2026"). */
export function displayDay(text: WorkspaceText, day: DayKey): string {
  const date = parseDayKey(day);
  if (date === null) return day;
  return new Intl.DateTimeFormat(text.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export interface AgeView {
  /** "25 years, 3 months and 9 days". */
  readonly headline: string;
  /** "Age on 1 August 2026" or "Age today, 10 December 2026". */
  readonly caption: string;
  /** The same age counted other ways, and the next birthday. */
  readonly facts: readonly { readonly label: string; readonly value: string }[];
}

export function ageView(text: WorkspaceText, result: AgeResult): AgeView {
  const copy = text.messages.calculator.age;
  const { age } = result;
  const date = displayDay(text, result.asOn);
  return {
    headline: text.format(copy.age, { years: age.years, months: age.months, days: age.days }),
    caption: text.format(result.today ? copy.onToday : copy.onDay, { date }),
    facts: [
      {
        label: copy.inMonths,
        value: text.format(copy.months, { months: age.totalMonths, days: age.days }),
      },
      {
        label: copy.inWeeks,
        value: text.format(copy.weeks, {
          weeks: age.totalWeeks,
          days: age.weekRemainderDays,
        }),
      },
      { label: copy.inDays, value: text.format(copy.days, { days: age.totalDays }) },
      {
        label: copy.nextBirthday,
        value: text.format(copy.nextBirthdayValue, {
          date: displayDay(text, age.nextBirthday),
          days: age.daysToNextBirthday,
        }),
      },
    ],
  };
}
