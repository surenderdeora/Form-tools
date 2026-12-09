/**
 * Add name and date on photo (AGENTS.md §5, §7, ADR-0066): the text printed in a white strip
 * under the photo, the size settings it shares with the photo resizer, and the engine job they
 * make. The name and the date are personal, so unlike every other setting they are kept out of
 * the address: they live only in the page while it is open.
 */
import { NAME_DATE_STRIP } from '@formtools/shared/constants';
import { parseDayKey } from '@formtools/shared/dates';
import {
  IMAGE_OUTPUT_FORMATS,
  STRIP_DATE_FORMATS,
  type ToolDefaults,
} from '@formtools/shared/tools';
import type { NameDateJob } from '@formtools/tool-engine/image/name-date';
import { normalizeName } from '@formtools/tool-engine/image/strip';
import {
  readNumberField,
  type FieldProblem,
  type FieldProblems,
  type FieldSpecs,
  type FieldValues,
} from './fields';
import {
  DIMENSION_FIELDS,
  fieldText,
  KB_FIELDS,
  readDimensions,
  readKbRange,
} from './size-settings';

export type NameDateDefaults = Extract<ToolDefaults, { readonly engine: 'image-name-date' }>;

/** The strip's share of the image height, as whole percentages. */
const STRIP_PERCENT = {
  min: Math.round(NAME_DATE_STRIP.minRatio * 100),
  max: Math.round(NAME_DATE_STRIP.maxRatio * 100),
};

export const NAME_DATE_FIELDS = {
  ...KB_FIELDS,
  ...DIMENSION_FIELDS,
  format: { kind: 'choice', param: 'fmt', options: IMAGE_OUTPUT_FORMATS },
  dateFormat: { kind: 'choice', param: 'df', options: STRIP_DATE_FORMATS },
  stripPercent: { kind: 'number', param: 'strip', ...STRIP_PERCENT, whole: true },
  lockDimensions: { kind: 'flag', param: 'exact' },
  allowUpscale: { kind: 'flag', param: 'enlarge' },
} as const satisfies FieldSpecs;

export type NameDateSettings = FieldValues<typeof NAME_DATE_FIELDS>;

/** What is printed, as typed: never written to the address. */
export interface StripInput {
  readonly name: string;
  /** `YYYY-MM-DD` from the date field, or empty to print the name alone. */
  readonly date: string;
}

export const EMPTY_STRIP_INPUT: StripInput = { name: '', date: '' };

export type NameDateProblems = FieldProblems<typeof NAME_DATE_FIELDS> &
  Partial<Record<keyof StripInput, FieldProblem>>;

/** The settings the page starts with. Pixels a form names are kept exactly once typed. */
export function nameDateDefaults(defaults: NameDateDefaults): NameDateSettings {
  return {
    maxKb: fieldText(defaults.maxKb),
    minKb: '',
    width: '',
    height: '',
    unit: 'px',
    dpi: '',
    format: 'jpeg',
    dateFormat: defaults.dateFormat,
    stripPercent: fieldText(Math.round(defaults.stripRatio * 100)),
    lockDimensions: true,
    allowUpscale: true,
  };
}

/**
 * The name as it is printed: control characters, which cannot be printed and only arrive in
 * pasted text, become spaces before the engine's own normalization.
 */
export function printedName(name: string): string {
  return normalizeName(name.replaceAll(/\p{Cc}/gu, ' '));
}

/**
 * The problems to show: having nothing to print is a problem only once there is a photo to print
 * on, so an empty page does not greet people with an error.
 */
export function shownProblems(problems: NameDateProblems, hasPhoto: boolean): NameDateProblems {
  if (hasPhoto || problems.name?.kind !== 'nameOrDate') return problems;
  const shown = { ...problems };
  delete shown.name;
  return shown;
}

export type NameDatePlan =
  | { readonly ok: true; readonly job: NameDateJob }
  | { readonly ok: false; readonly problems: NameDateProblems };

function readStripInput(input: StripInput, problems: NameDateProblems) {
  const name = printedName(input.name);
  if (Array.from(name).length > NAME_DATE_STRIP.maxNameLength) {
    problems.name = { kind: 'tooLong', max: NAME_DATE_STRIP.maxNameLength };
  }
  const date = input.date.trim();
  if (date !== '' && parseDayKey(date) === null) problems.date = { kind: 'date' };
  if (name === '' && date === '') problems.name = { kind: 'nameOrDate' };
  return { name, date: date === '' ? null : date };
}

/** The engine job for the settings and the text, or what to fix first. */
export function planNameDate(settings: NameDateSettings, input: StripInput): NameDatePlan {
  const problems: NameDateProblems = {};
  const text = readStripInput(input, problems);
  const range = readKbRange(settings, problems, { max: true, min: false });
  const { width, height, dpi } = readDimensions(settings, problems);
  const strip = readNumberField(NAME_DATE_FIELDS.stripPercent, settings.stripPercent);
  if (!strip.ok) problems.stripPercent = strip.problem;
  else if (strip.value === null) problems.stripPercent = { kind: 'required' };
  if (range === null || !strip.ok || strip.value === null || Object.keys(problems).length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    job: {
      crop: null,
      width,
      height,
      stripRatio: strip.value / 100,
      name: text.name,
      date: text.date,
      dateFormat: settings.dateFormat,
      format: settings.format,
      range,
      // Unused: with a size range the engine searches for the quality itself.
      quality: 1,
      lockDimensions: settings.lockDimensions && (width !== null || height !== null),
      allowUpscale: settings.allowUpscale,
      dpi,
    },
  };
}

/** The settings and the text as the workspace keeps them, together. */
export interface NameDateDraft {
  readonly values: NameDateSettings;
  readonly input: StripInput;
}

export function planDraft(draft: NameDateDraft): NameDatePlan {
  return planNameDate(draft.values, draft.input);
}

/**
 * The settings and the printed text as one string, which changes whenever either does; spaces
 * that change nothing on the photo change nothing here either. It stays in the page's memory.
 */
export function nameDateKey(settingsKey: string, job: NameDateJob): string {
  return `${settingsKey}&text=${JSON.stringify([job.name, job.date])}`;
}
