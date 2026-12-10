/**
 * Settings fields of the tool workspaces (ADR-0064). Each tool describes its fields once: the
 * values are kept as typed (numbers as text, so people can type freely), mirrored in the query
 * string with short names where they differ from the page's defaults (an emptied number field as
 * an empty parameter, `min=`), and checked before a job reaches the engine.
 */

import { parseDayKey, type DayKey } from '@formtools/shared/dates';
import type { AppError } from '@formtools/shared/errors';

/** How long typing pauses before the files are processed again with the new settings. */
export const SETTINGS_DEBOUNCE_MS = 400;

export type FieldSpec =
  | {
      readonly kind: 'number';
      /** Query-string name. */
      readonly param: string;
      /** A negative minimum lets people type a minus sign. */
      readonly min: number;
      readonly max: number;
      readonly whole: boolean;
      /** Most decimal places accepted; any number of them when absent. */
      readonly decimals?: number;
    }
  | { readonly kind: 'choice'; readonly param: string; readonly options: readonly string[] }
  /** A calendar day (`YYYY-MM-DD`, as date inputs give it) from `min` to `max`. */
  | { readonly kind: 'date'; readonly param: string; readonly min: DayKey; readonly max: DayKey }
  | { readonly kind: 'flag'; readonly param: string }
  /** Words or numbers as typed, such as page ranges; a link with longer text is ignored. */
  | { readonly kind: 'text'; readonly param: string; readonly maxLength: number };

export type FieldSpecs = Readonly<Record<string, FieldSpec>>;

type ValueOf<S extends FieldSpec> = S extends { readonly kind: 'flag' }
  ? boolean
  : S extends { readonly kind: 'choice'; readonly options: readonly (infer T)[] }
    ? T
    : string;

export type FieldValues<F extends FieldSpecs> = { readonly [K in keyof F]: ValueOf<F[K]> };

export type FieldProblem =
  | { readonly kind: 'required' }
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly whole: boolean }
  /** The minimum, read as 1024-byte KB, is above the maximum read as 1000-byte KB. */
  | { readonly kind: 'minAboveMax'; readonly minBytes: number; readonly maxBytes: number }
  /** Sizes in cm, mm or inches need a DPI. */
  | { readonly kind: 'dpiForUnit' }
  /** A size in cm, mm or inches comes to fewer than 1 or more than `max` pixels at this DPI. */
  | { readonly kind: 'pixels'; readonly pixels: number; readonly max: number }
  /** Nothing to print: neither a name nor a date. */
  | { readonly kind: 'nameOrDate' }
  /** Text longer than `max` characters. */
  | { readonly kind: 'tooLong'; readonly max: number }
  /** A date that does not exist. */
  | { readonly kind: 'date' }
  /** Page numbers that are not numbers and ranges separated by commas, such as 1-3, 5. */
  | { readonly kind: 'pageRanges' }
  /** More decimal places than the field takes. */
  | { readonly kind: 'decimals'; readonly max: number }
  /** A CGPA formula of one's own that turns no CGPA into 0–100 %. */
  | { readonly kind: 'cgpaFormula' }
  /** What the engine found wrong with this field's value, in its own words. */
  | { readonly kind: 'error'; readonly error: AppError };

export type FieldProblems<F extends FieldSpecs> = Partial<Record<keyof F, FieldProblem>>;

/** A plan made from settings: ready to run, or stopped by problems in some fields. */
export type SettingsPlan<P> = { readonly ok: true } | { readonly ok: false; readonly problems: P };

/**
 * The problems the fields show (ADR-0066). A problem appears once typing pauses, with the
 * settings the files are processed with (`settled`), and goes with the keystroke that fixes it
 * (`live`, the settings as typed), in its current wording. Fixing a setting therefore never
 * moves the controls below it a moment later, while people reach for them.
 */
export function visibleProblems<K extends string>(
  settled: SettingsPlan<Partial<Record<K, FieldProblem>>>,
  live: SettingsPlan<Partial<Record<K, FieldProblem>>>,
): Partial<Record<K, FieldProblem>> {
  const shown: Partial<Record<K, FieldProblem>> = {};
  if (settled.ok || live.ok) return shown;
  for (const key in settled.problems) {
    const problem = live.problems[key];
    if (problem !== undefined) shown[key] = problem;
  }
  return shown;
}

/** A number as people type it: digits with an optional decimal point (group commas ignored). */
export function parseDecimal(text: string): number | null {
  const plain = text.trim().replaceAll(/[\s,]/gu, '');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/u.test(plain)) return null;
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}

/** A number that may start with a minus sign (a hyphen, or the "−" some keyboards type). */
export function parseSignedDecimal(text: string): number | null {
  const trimmed = text.trim();
  const negative = /^[-\u2212]/u.test(trimmed);
  const value = parseDecimal(negative ? trimmed.slice(1) : trimmed);
  // `-0` is zero.
  return value === null ? null : negative && value !== 0 ? -value : value;
}

/** Decimal places a number needs, as typed: "7.05" and "7.0500" have 2. */
function decimalPlaces(text: string): number {
  const plain = text.trim();
  const point = plain.indexOf('.');
  return point === -1 ? 0 : plain.slice(point + 1).replace(/0+$/u, '').length;
}

/** The number in a field, null when it is empty, or why it cannot be used. */
export function readNumberField(
  spec: Extract<FieldSpec, { kind: 'number' }>,
  text: string,
):
  | { readonly ok: true; readonly value: number | null }
  | { readonly ok: false; readonly problem: FieldProblem } {
  if (text.trim() === '') return { ok: true, value: null };
  const value = spec.min < 0 ? parseSignedDecimal(text) : parseDecimal(text);
  const fits =
    value !== null &&
    value >= spec.min &&
    value <= spec.max &&
    (!spec.whole || Number.isInteger(value));
  if (!fits) {
    return {
      ok: false,
      problem: { kind: 'range', min: spec.min, max: spec.max, whole: spec.whole },
    };
  }
  if (spec.decimals !== undefined && decimalPlaces(text) > spec.decimals) {
    return { ok: false, problem: { kind: 'decimals', max: spec.decimals } };
  }
  return { ok: true, value };
}

/** Whether `text` is a calendar day the field takes. */
export function isDayInField(spec: Extract<FieldSpec, { kind: 'date' }>, text: string): boolean {
  // Day keys compare as text in calendar order.
  return parseDayKey(text) !== null && text >= spec.min && text <= spec.max;
}

/** The value a parameter gives its field, or null when it cannot be used there. */
function readParam(spec: FieldSpec, raw: string): string | boolean | null {
  switch (spec.kind) {
    case 'number': {
      // Empty is a value of its own: a link can empty a field whose default is a number.
      if (raw.trim() === '') return '';
      return readNumberField(spec, raw).ok ? raw.trim() : null;
    }
    case 'choice':
      return spec.options.includes(raw) ? raw : null;
    case 'flag':
      return raw === '1' ? true : raw === '0' ? false : null;
    case 'text':
      return raw.length <= spec.maxLength ? raw : null;
    case 'date':
      return raw === '' || isDayInField(spec, raw) ? raw : null;
  }
}

/**
 * Settings from a query string: each known parameter with a usable value replaces the default;
 * anything else is ignored, so a mistyped link still opens the tool.
 */
export function readFieldQuery<F extends FieldSpecs>(
  specs: F,
  query: URLSearchParams,
  defaults: FieldValues<F>,
): FieldValues<F> {
  const values: Record<string, unknown> = { ...defaults };
  for (const [name, spec] of Object.entries(specs)) {
    const raw = query.get(spec.param);
    const value = raw === null ? null : readParam(spec, raw);
    if (value !== null) values[name] = value;
  }
  // Every field was copied from `defaults` and replaced only by a value of its own kind.
  return values as FieldValues<F>;
}

/**
 * The query string for `values`: other parameters are kept, the fields' parameters are written
 * only where they differ from the defaults (an empty number field as `name=`), and values that
 * cannot be used are left out.
 */
export function writeFieldQuery<F extends FieldSpecs>(
  specs: F,
  values: FieldValues<F>,
  defaults: FieldValues<F>,
  current: URLSearchParams,
): URLSearchParams {
  const query = new URLSearchParams(current);
  for (const [name, spec] of Object.entries(specs)) {
    query.delete(spec.param);
    const value: unknown = values[name];
    const written = typeof value === 'string' ? readParam(spec, value) : value;
    // Compared once trimmed, so " 50 " needs no parameter on a page that starts at 50.
    if (written === defaults[name]) continue;
    if (typeof written === 'boolean') query.set(spec.param, written ? '1' : '0');
    else if (typeof written === 'string') query.set(spec.param, written);
  }
  return query;
}

/** The settings as one string, which changes whenever a setting does. */
export function settingsKey<F extends FieldSpecs>(specs: F, values: FieldValues<F>): string {
  return Object.keys(specs)
    .map((name) => `${name}=${String(values[name])}`)
    .join('&');
}
