import { describe, expect, it, vi } from 'vitest';
import type { AppError, ErrorCode } from '@formtools/shared/errors';
import { getTool } from '@formtools/shared/tools';
import {
  AGE_DEFAULTS,
  AGE_FIELDS,
  ageView,
  planAge,
  type AgeDraft,
  type AgeField,
  type AgePlan,
} from './age';
import {
  CGPA_FIELDS,
  CGPA_INPUT,
  cgpaDefaults,
  cgpaView,
  planCgpa,
  type CgpaPlan,
  type CgpaSettings,
} from './cgpa';
import {
  isDayInField,
  parseSignedDecimal,
  readFieldQuery,
  readNumberField,
  writeFieldQuery,
  type FieldProblem,
} from './fields';
import { workspaceText } from './page-text';
import { createWorkspaceText, problemText, type WorkspaceText } from './text';

vi.mock('next-intl/server', () => import('@/test/intl'));

async function textOf(locale: 'en' | 'hi'): Promise<WorkspaceText> {
  return createWorkspaceText(await workspaceText(locale));
}

/** The engine error a problem shows, by its code and details. */
function errorOf(problem: FieldProblem | undefined): Pick<AppError, 'code' | 'details'> | null {
  return problem?.kind === 'error'
    ? { code: problem.error.code, details: problem.error.details }
    : null;
}

function errorProblem(code: ErrorCode, details?: Record<string, unknown>) {
  return { code, details };
}

const NO_FORMULA = cgpaDefaults({ engine: 'cgpa', formula: null });

function plan(cgpa: string, settings: Partial<CgpaSettings>): CgpaPlan {
  return planCgpa({ cgpa, settings: { ...NO_FORMULA, ...settings } });
}

describe('numbers that may be negative or need few decimals', () => {
  it('read a minus sign typed as a hyphen or as the minus character', () => {
    expect(parseSignedDecimal('-7.5')).toBe(-7.5);
    expect(parseSignedDecimal(' −7.5 ')).toBe(-7.5);
    expect(parseSignedDecimal('2.5')).toBe(2.5);
    expect(Object.is(parseSignedDecimal('-0'), 0)).toBe(true);
    for (const text of ['', '-', '--5', '+5', '5-', 'ten']) {
      expect(parseSignedDecimal(text), text).toBeNull();
    }
  });

  it('take a minus sign only in a field whose range goes below zero', () => {
    const offset = CGPA_FIELDS.offset;
    expect(readNumberField(offset, '-7.5')).toEqual({ ok: true, value: -7.5 });
    expect(readNumberField(offset, '−100')).toEqual({ ok: true, value: -100 });
    expect(readNumberField(offset, '-100.5')).toEqual({
      ok: false,
      problem: { kind: 'range', min: -100, max: 100, whole: false },
    });
    expect(readNumberField(CGPA_INPUT, '-1')).toEqual({
      ok: false,
      problem: { kind: 'range', min: 0, max: 10, whole: false },
    });
  });

  it('count the decimal places typed, without trailing zeros, after the range', () => {
    expect(readNumberField(CGPA_INPUT, '7.1234')).toEqual({ ok: true, value: 7.1234 });
    expect(readNumberField(CGPA_INPUT, '7.50000')).toEqual({ ok: true, value: 7.5 });
    expect(readNumberField(CGPA_INPUT, '7.12345')).toEqual({
      ok: false,
      problem: { kind: 'decimals', max: 4 },
    });
    expect(readNumberField(CGPA_INPUT, '10.12345')).toEqual({
      ok: false,
      problem: { kind: 'range', min: 0, max: 10, whole: false },
    });
  });

  it('carry the formula and its numbers in the address, never the CGPA', () => {
    const defaults = NO_FORMULA;
    const custom: CgpaSettings = { formula: 'custom', multiplier: '10', offset: '-7.5' };
    const query = writeFieldQuery(CGPA_FIELDS, custom, defaults, new URLSearchParams());
    expect(query.toString()).toBe('f=custom&m=10&o=-7.5');
    expect(readFieldQuery(CGPA_FIELDS, query, defaults)).toEqual(custom);
    expect(
      readFieldQuery(CGPA_FIELDS, new URLSearchParams('f=times-11&m=0&o=1.23456'), defaults),
    ).toEqual(defaults);
    expect(Object.values(CGPA_FIELDS).map((field) => field.param)).not.toContain(CGPA_INPUT.param);
  });
});

describe('calendar days in a field', () => {
  const asOn = AGE_FIELDS.asOn;

  it('take real days from the first to the last day the field allows', () => {
    expect(isDayInField(asOn, '2026-08-01')).toBe(true);
    expect(isDayInField(asOn, '1900-01-01')).toBe(true);
    expect(isDayInField(asOn, '2100-12-31')).toBe(true);
    for (const text of ['1899-12-31', '2101-01-01', '2026-02-29', '2026-13-01', '1-8-2026', '']) {
      expect(isDayInField(asOn, text), text).toBe(false);
    }
  });

  it('come from the address only when they are usable, and empty means today', () => {
    const read = (query: string) =>
      readFieldQuery(AGE_FIELDS, new URLSearchParams(query), AGE_DEFAULTS);
    expect(read('on=2026-08-01')).toEqual({ asOn: '2026-08-01' });
    expect(read('on=')).toEqual({ asOn: '' });
    expect(read('on=2026-02-30')).toEqual(AGE_DEFAULTS);
    expect(read('on=01-08-2026')).toEqual(AGE_DEFAULTS);
    expect(
      writeFieldQuery(AGE_FIELDS, { asOn: '2026-08-01' }, AGE_DEFAULTS, new URLSearchParams()),
    ).toEqual(new URLSearchParams('on=2026-08-01'));
    expect(
      writeFieldQuery(AGE_FIELDS, AGE_DEFAULTS, AGE_DEFAULTS, new URLSearchParams()).toString(),
    ).toBe('');
  });
});

describe('the age calculator', () => {
  const draft = (
    birth: string,
    asOn: string,
    today = '2026-12-10',
    changedLast: AgeField = 'birth',
  ): AgeDraft => ({ birth, settings: { asOn }, today, changedLast });
  const ageIn = (plan: AgePlan) => (plan.ok && plan.result !== null ? plan.result.age : null);

  it('waits for a date of birth, and for the day the device is on', () => {
    expect(planAge(draft('', '2026-08-01'))).toEqual({ ok: true, result: null });
    expect(planAge(draft('2000-03-15', '', ''))).toEqual({ ok: true, result: null });
  });

  it('counts the age on the date chosen, or today while it is empty', () => {
    const chosen = planAge(draft('2000-03-15', '2026-08-01'));
    expect(chosen).toMatchObject({ ok: true, result: { asOn: '2026-08-01', today: false } });
    expect(ageIn(chosen)).toMatchObject({ years: 26, months: 4, days: 17 });
    const today = planAge(draft('2000-03-15', '', '2026-08-01'));
    expect(today).toMatchObject({ ok: true, result: { asOn: '2026-08-01', today: true } });
    expect(ageIn(today)).toEqual(ageIn(chosen));
  });

  it('gives the answers the page copy quotes', () => {
    // 29 February: a year older on 28 February when the year has no 29 February.
    expect(ageIn(planAge(draft('2004-02-29', '2025-02-28')))).toMatchObject({
      years: 21,
      months: 0,
      days: 0,
    });
    expect(ageIn(planAge(draft('2004-02-29', '2025-02-27')))).toMatchObject({
      years: 20,
      months: 11,
      days: 29,
    });
    // The 31st: a month on the last day of February.
    expect(ageIn(planAge(draft('2001-01-31', '2001-02-28')))).toMatchObject({
      years: 0,
      months: 1,
      days: 0,
    });
    // The last day is not counted: one day from 1 August to 2 August.
    expect(ageIn(planAge(draft('2026-08-01', '2026-08-02')))).toMatchObject({ totalDays: 1 });
  });

  it('shows a date of birth after the "as on" date at the date changed last', () => {
    const order = errorProblem('DATE_ORDER_INVALID');
    // After today, even just after the "as on" date was cleared: the empty field is not marked.
    const marked = (plan: AgePlan) => (plan.ok ? [] : Object.keys(plan.problems));
    const typedBirth = planAge(draft('2027-01-01', '', '2026-12-10', 'asOn'));
    expect(marked(typedBirth)).toEqual(['birth']);
    expect(typedBirth.ok ? null : errorOf(typedBirth.problems.birth)).toEqual(order);
    // A link brought the "as on" date and the date of birth was typed after it.
    const linked = planAge(draft('2027-01-01', '2026-08-01'));
    expect(marked(linked)).toEqual(['birth']);
    expect(linked.ok ? null : errorOf(linked.problems.birth)).toEqual(order);
    const typedAsOn = planAge(draft('2000-03-15', '1999-01-01', '2026-12-10', 'asOn'));
    expect(marked(typedAsOn)).toEqual(['asOn']);
    expect(typedAsOn.ok ? null : errorOf(typedAsOn.problems.asOn)).toEqual(order);
  });

  it('marks the date the calculator cannot use', () => {
    const birth = planAge(draft('1899-12-31', '2026-08-01'));
    expect(birth.ok ? null : errorOf(birth.problems.birth)).toEqual(
      errorProblem('DATE_INVALID', { field: 'birth' }),
    );
    const asOn = planAge(draft('2000-03-15', '2101-01-01'));
    expect(asOn.ok ? null : errorOf(asOn.problems.asOn)).toEqual(
      errorProblem('DATE_INVALID', { field: 'asOn' }),
    );
  });

  it('writes the age, the same age counted other ways and the next birthday', async () => {
    const plan = planAge(draft('2025-07-01', '2026-08-01'));
    if (!plan.ok || plan.result === null) throw new Error('no age');
    expect(ageView(await textOf('en'), plan.result)).toEqual({
      headline: '1 year, 1 month and 0 days',
      caption: 'Age on 1 August 2026',
      facts: [
        { label: 'In months', value: '13 months and 0 days' },
        { label: 'In weeks', value: '56 weeks and 4 days' },
        { label: 'In days', value: '396 days' },
        { label: 'Next birthday', value: '1 July 2027, in 334 days' },
      ],
    });
    expect(ageView(await textOf('hi'), plan.result)).toEqual({
      headline: '1 साल, 1 महीना और 0 दिन',
      caption: '1 अगस्त 2026 को उम्र',
      facts: [
        { label: 'महीनों में', value: '13 महीने और 0 दिन' },
        { label: 'हफ़्तों में', value: '56 हफ़्ते और 4 दिन' },
        { label: 'दिनों में', value: '396 दिन' },
        { label: 'अगला जन्मदिन', value: '1 जुलाई 2027, 334 दिन बाद' },
      ],
    });
  });

  it('says when the age is today’s, and groups the thousands of days', async () => {
    const plan = planAge(draft('1950-01-01', '', '2026-08-01'));
    if (!plan.ok || plan.result === null) throw new Error('no age');
    const view = ageView(await textOf('en'), plan.result);
    expect(view.caption).toBe('Age today, 1 August 2026');
    expect(view.facts[2]).toEqual({ label: 'In days', value: '27,971 days' });
  });
});

describe('CGPA to percentage', () => {
  it('starts with no formula chosen, unless the page names one', () => {
    expect(NO_FORMULA).toEqual({ formula: '', multiplier: '', offset: '0' });
    expect(getTool('cgpa-to-percentage').defaults).toEqual({ engine: 'cgpa', formula: null });
    expect(cgpaDefaults({ engine: 'cgpa', formula: 'multiply-10' }).formula).toBe('multiply-10');
  });

  it('asks for the CGPA, then for the formula', () => {
    expect(plan('', {})).toEqual({ ok: true, outcome: { kind: 'enter-cgpa' } });
    expect(plan(' ', { formula: 'multiply-10' })).toEqual({
      ok: true,
      outcome: { kind: 'enter-cgpa' },
    });
    expect(plan('7.05', {})).toEqual({ ok: true, outcome: { kind: 'choose-formula' } });
  });

  it('converts with the formula chosen and shows the working', async () => {
    const en = await textOf('en');
    const shown = (result: CgpaPlan) =>
      result.ok && result.outcome.kind === 'result' ? cgpaView(en, result.outcome.result) : null;
    expect(shown(plan('7.05', { formula: 'multiply-9-5' }))).toEqual({
      caption: 'CGPA × 9.5',
      headline: '66.98 %',
      working: '7.05 × 9.5 = 66.98 %',
      rounded: true,
    });
    expect(shown(plan('8', { formula: 'subtract-0-75-multiply-10' }))).toEqual({
      caption: '(CGPA − 0.75) × 10',
      headline: '72.5 %',
      working: '(8 − 0.75) × 10 = 72.5 %',
      rounded: false,
    });
    expect(shown(plan('7.85', { formula: 'multiply-10' }))?.working).toBe('7.85 × 10 = 78.5 %');
    const custom = (multiplier: string, offset: string, cgpa = '7.5') =>
      shown(plan(cgpa, { formula: 'custom', multiplier, offset }))?.working;
    expect(custom('10', '-5')).toBe('7.5 × 10 − 5 = 70 %');
    expect(custom('10', '−5')).toBe('7.5 × 10 − 5 = 70 %');
    expect(custom('9', '2.5', '8')).toBe('8 × 9 + 2.5 = 74.5 %');
    expect(custom('10', '0')).toBe('7.5 × 10 = 75 %');
    expect(custom('10', '')).toBe('7.5 × 10 = 75 %');
    const hi = await textOf('hi');
    const hindi = plan('7.05', { formula: 'multiply-9-5' });
    expect(
      hindi.ok && hindi.outcome.kind === 'result' ? cgpaView(hi, hindi.outcome.result) : null,
    ).toEqual({
      caption: 'CGPA × 9.5',
      headline: '66.98 %',
      working: '7.05 × 9.5 = 66.98 %',
      rounded: true,
    });
  });

  it('marks the numbers of a formula of one’s own that cannot be used', () => {
    expect(plan('7', { formula: 'custom' })).toEqual({
      ok: false,
      problems: { multiplier: { kind: 'required' } },
    });
    expect(plan('7', { formula: 'custom', multiplier: '0', offset: '1.23456' })).toEqual({
      ok: false,
      problems: {
        multiplier: { kind: 'range', min: 0.01, max: 100, whole: false },
        offset: { kind: 'decimals', max: 4 },
      },
    });
    // Every CGPA from 0 to 10 gives less than 0 %: both numbers are what to change.
    expect(plan('7', { formula: 'custom', multiplier: '1', offset: '-100' })).toEqual({
      ok: false,
      problems: { multiplier: { kind: 'cgpaFormula' }, offset: { kind: 'cgpaFormula' } },
    });
    // The numbers of a listed formula are not used, so they are not checked.
    expect(plan('7', { formula: 'multiply-10', multiplier: 'abc', offset: 'x' })).toMatchObject({
      ok: true,
    });
  });

  it('marks a CGPA outside the field, or one the formula cannot convert', () => {
    expect(plan('10.5', { formula: 'multiply-10' })).toEqual({
      ok: false,
      problems: { cgpa: { kind: 'range', min: 0, max: 10, whole: false } },
    });
    const low = plan('0.5', { formula: 'subtract-0-75-multiply-10' });
    expect(low.ok ? null : errorOf(low.problems.cgpa)).toEqual(
      errorProblem('CGPA_OUT_OF_RANGE', { min: 0.75, max: 10 }),
    );
  });
});

describe('what the calculators’ problems say', () => {
  it('names limits exactly, never rounded to a number the field refuses', async () => {
    const en = await textOf('en');
    expect(problemText(en, { kind: 'range', min: 0.01, max: 100, whole: false })).toBe(
      'Enter a number from 0.01 to 100.',
    );
    expect(problemText(en, { kind: 'range', min: -100, max: 100, whole: false })).toBe(
      'Enter a number from -100 to 100.',
    );
    // The image size fields start at 0.01 too (cm, mm or inches), with Indian grouping.
    expect(problemText(en, { kind: 'range', min: 0.01, max: 100_000, whole: false })).toBe(
      'Enter a number from 0.01 to 1,00,000.',
    );
  });

  it('names the decimal places, the formula and the engine’s own words', async () => {
    const en = await textOf('en');
    expect(problemText(en, { kind: 'decimals', max: 4 })).toBe('Use at most 4 decimal places.');
    expect(problemText(en, { kind: 'decimals', max: 1 })).toBe('Use at most 1 decimal place.');
    expect(problemText(en, { kind: 'cgpaFormula' })).toMatch(/^With these numbers, no CGPA/u);
    const low = plan('0.5', { formula: 'subtract-0-75-multiply-10' });
    expect(
      low.ok || low.problems.cgpa === undefined ? null : problemText(en, low.problems.cgpa),
    ).toBe(
      'This formula works for a CGPA from 0.75 to 10. Check the CGPA you entered and the formula your university uses.',
    );
    const hi = await textOf('hi');
    expect(problemText(hi, { kind: 'decimals', max: 4 })).toBe(
      'दशमलव के बाद ज़्यादा से ज़्यादा 4 अंक लिखें।',
    );
  });
});
