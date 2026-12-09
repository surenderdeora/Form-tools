import { describe, expect, it, vi } from 'vitest';
import { NAME_DATE_STRIP } from '@formtools/shared/constants';
import { getTool } from '@formtools/shared/tools';
import { readFieldQuery, settingsKey, writeFieldQuery } from './fields';
import {
  EMPTY_STRIP_INPUT,
  NAME_DATE_FIELDS,
  nameDateDefaults,
  nameDateKey,
  planNameDate,
  printedName,
  shownProblems,
  type NameDateDefaults,
  type NameDateProblems,
} from './name-date';
import { workspaceText } from './page-text';
import { createWorkspaceText, problemText } from './text';

vi.mock('next-intl/server', () => import('@/test/intl'));

function toolDefaults(): NameDateDefaults {
  const { defaults } = getTool('add-name-date-on-photo');
  if (defaults.engine !== 'image-name-date') throw new Error('The tool has another engine');
  return defaults;
}

const DEFAULTS = nameDateDefaults(toolDefaults());
const TEXT = { name: 'RAHUL KUMAR', date: '2026-03-07' };

function jobOf(plan: ReturnType<typeof planNameDate>) {
  if (!plan.ok) throw new Error(`Expected a job, got ${JSON.stringify(plan.problems)}`);
  return plan.job;
}

describe('add name and date on photo', () => {
  it('starts from the tool’s defaults: 50 KB, the photo’s own size and an 18 % strip', () => {
    expect(DEFAULTS).toEqual({
      maxKb: '50',
      minKb: '',
      width: '',
      height: '',
      unit: 'px',
      dpi: '',
      format: 'jpeg',
      dateFormat: 'DD/MM/YYYY',
      stripPercent: '18',
      lockDimensions: true,
      allowUpscale: true,
    });
    expect(planNameDate(DEFAULTS, TEXT)).toEqual({
      ok: true,
      job: {
        crop: null,
        width: null,
        height: null,
        stripRatio: 0.18,
        name: 'RAHUL KUMAR',
        date: '2026-03-07',
        dateFormat: 'DD/MM/YYYY',
        format: 'jpeg',
        range: { minBytes: 0, maxBytes: 50_000 },
        quality: 1,
        // Nothing to keep exactly until a size is typed.
        lockDimensions: false,
        allowUpscale: true,
        dpi: null,
      },
    });
  });

  it('keeps typed pixels exactly, the strip counted inside them', () => {
    const job = jobOf(
      planNameDate(
        { ...DEFAULTS, width: '200', height: '230', minKb: '20', dpi: '200', stripPercent: '25' },
        TEXT,
      ),
    );
    expect(job).toMatchObject({
      width: 200,
      height: 230,
      stripRatio: 0.25,
      range: { minBytes: 20_480, maxBytes: 50_000 },
      lockDimensions: true,
      dpi: 200,
    });
    // Every whole percentage the engine accepts is read as the same ratio.
    for (let percent = 10; percent <= 40; percent += 1) {
      const ratio = jobOf(
        planNameDate({ ...DEFAULTS, stripPercent: String(percent) }, TEXT),
      ).stripRatio;
      expect(ratio).toBeGreaterThanOrEqual(NAME_DATE_STRIP.minRatio);
      expect(ratio).toBeLessThanOrEqual(NAME_DATE_STRIP.maxRatio);
      expect(Math.round(ratio * 100)).toBe(percent);
    }
  });

  it('prints a name alone, a date alone, or both', () => {
    expect(jobOf(planNameDate(DEFAULTS, { name: 'Asha', date: '' }))).toMatchObject({
      name: 'Asha',
      date: null,
    });
    expect(jobOf(planNameDate(DEFAULTS, { name: '  ', date: '2026-03-07' }))).toMatchObject({
      name: '',
      date: '2026-03-07',
    });
    expect(planNameDate(DEFAULTS, EMPTY_STRIP_INPUT)).toEqual({
      ok: false,
      problems: { name: { kind: 'nameOrDate' } },
    });
  });

  it('prints the name as the engine does, with pasted control characters as spaces', () => {
    expect(printedName('  rahul \t kumar ')).toBe('rahul kumar');
    expect(printedName('RAHUL\u0007KUMAR\u0085')).toBe('RAHUL KUMAR');
    // Composed as NFC: "क" + nukta becomes one letter, as the engine prints it.
    expect(printedName('क़')).toBe('क़'.normalize('NFC'));
    expect(printedName('राहुल  कुमार')).toBe('राहुल कुमार');
  });

  it('says what to fix', () => {
    const tooLong = 'A'.repeat(NAME_DATE_STRIP.maxNameLength + 1);
    expect(
      planNameDate(
        { ...DEFAULTS, maxKb: '', stripPercent: '9' },
        { name: tooLong, date: '2026-02-30' },
      ),
    ).toEqual({
      ok: false,
      problems: {
        name: { kind: 'tooLong', max: NAME_DATE_STRIP.maxNameLength },
        date: { kind: 'date' },
        maxKb: { kind: 'required' },
        stripPercent: { kind: 'range', min: 10, max: 40, whole: true },
      },
    });
    // The limit counts characters as the engine does (code points), not UTF-16 units.
    const astral = '\u{1D400}';
    expect(planNameDate(DEFAULTS, { name: astral.repeat(80), date: '' }).ok).toBe(true);
    expect(planNameDate(DEFAULTS, { name: astral.repeat(81), date: '' })).toEqual({
      ok: false,
      problems: { name: { kind: 'tooLong', max: 80 } },
    });
    expect(planNameDate({ ...DEFAULTS, stripPercent: '' }, TEXT)).toEqual({
      ok: false,
      problems: { stripPercent: { kind: 'required' } },
    });
  });

  it('asks for a name or a date only once there is a photo', () => {
    const empty: NameDateProblems = { name: { kind: 'nameOrDate' }, maxKb: { kind: 'required' } };
    expect(shownProblems(empty, false)).toEqual({ maxKb: { kind: 'required' } });
    expect(shownProblems(empty, true)).toBe(empty);
    const long: NameDateProblems = { name: { kind: 'tooLong', max: 80 } };
    expect(shownProblems(long, false)).toBe(long);
  });

  it('never puts the name or the date in the address', () => {
    const query = writeFieldQuery(
      NAME_DATE_FIELDS,
      { ...DEFAULTS, width: '200', dateFormat: 'DD.MM.YYYY', stripPercent: '20' },
      DEFAULTS,
      new URLSearchParams(),
    );
    expect(query.toString()).toBe('w=200&df=DD.MM.YYYY&strip=20');
    expect(readFieldQuery(NAME_DATE_FIELDS, query, DEFAULTS)).toMatchObject({
      width: '200',
      dateFormat: 'DD.MM.YYYY',
      stripPercent: '20',
    });
    expect(Object.keys(NAME_DATE_FIELDS)).not.toContain('name');
    expect(Object.keys(NAME_DATE_FIELDS)).not.toContain('date');
  });

  it('processes again when the printed text changes, not for spaces that change nothing', () => {
    const settings = settingsKey(NAME_DATE_FIELDS, DEFAULTS);
    const key = (name: string, date: string) =>
      nameDateKey(settings, jobOf(planNameDate(DEFAULTS, { name, date })));
    expect(key('Asha ', '')).toBe(key('Asha', ''));
    expect(key('Asha', '')).not.toBe(key('Asha', '2026-03-07'));
    expect(key('Asha', '2026-03-07')).not.toBe(key('Asha Rani', '2026-03-07'));
  });

  it('words its problems in both languages', async () => {
    const en = createWorkspaceText(await workspaceText('en'));
    const hi = createWorkspaceText(await workspaceText('hi'));
    expect(problemText(en, { kind: 'nameOrDate' })).toBe('Enter a name, a date or both.');
    expect(problemText(en, { kind: 'tooLong', max: 80 })).toBe('Use at most 80 characters.');
    expect(problemText(en, { kind: 'date' })).toBe(
      'Enter a real date, or pick one from the calendar.',
    );
    expect(problemText(hi, { kind: 'tooLong', max: 80 })).toBe('ज़्यादा से ज़्यादा 80 अक्षर लिखें।');
  });
});
