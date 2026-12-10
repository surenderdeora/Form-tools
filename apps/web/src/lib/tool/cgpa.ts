/**
 * CGPA to percentage (AGENTS.md §5, ADR-0069): the engine's `cgpaToPercentage` with the formula
 * people choose. No formula is chosen for them (ADR-0062): universities convert in different
 * ways, and the page names one only with an official source. The formula and its numbers are
 * settings a link can carry; the CGPA stays in the page.
 */
import { CGPA_LIMITS } from '@formtools/shared/constants';
import {
  CGPA_FORMULA_IDS,
  CGPA_FORMULAS,
  type CgpaFormula,
  type CgpaFormulaId,
  type ToolDefaults,
} from '@formtools/shared/tools';
import { cgpaToPercentage, type CgpaJob } from '@formtools/tool-engine/calculators/cgpa';
import { readNumberField, type FieldProblem, type FieldSpecs, type FieldValues } from './fields';
import type { WorkspaceText } from './text';

export type CgpaDefaults = Extract<ToolDefaults, { readonly engine: 'cgpa' }>;

/** No formula yet: people choose one. */
export const NO_FORMULA = '';

export const CGPA_FIELDS = {
  formula: { kind: 'choice', param: 'f', options: [NO_FORMULA, ...CGPA_FORMULA_IDS] },
  multiplier: {
    kind: 'number',
    param: 'm',
    // The engine takes any multiplier above 0; a field needs a smallest number to name.
    min: 0.01,
    max: CGPA_LIMITS.maxMultiplier,
    whole: false,
    decimals: CGPA_LIMITS.maxDecimals,
  },
  offset: {
    kind: 'number',
    param: 'o',
    min: -CGPA_LIMITS.maxOffset,
    max: CGPA_LIMITS.maxOffset,
    whole: false,
    decimals: CGPA_LIMITS.maxDecimals,
  },
} as const satisfies FieldSpecs;

/** The CGPA, checked like a field but kept out of the address. */
export const CGPA_INPUT = {
  kind: 'number',
  param: 'cgpa',
  min: 0,
  max: CGPA_LIMITS.maxCgpa,
  whole: false,
  decimals: CGPA_LIMITS.maxDecimals,
} as const;

export type CgpaSettings = FieldValues<typeof CGPA_FIELDS>;
/** Problems of the settings and of the CGPA. */
export type CgpaProblems = Partial<Record<keyof typeof CGPA_FIELDS | 'cgpa', FieldProblem>>;

export function cgpaDefaults(defaults: CgpaDefaults): CgpaSettings {
  return { formula: defaults.formula ?? NO_FORMULA, multiplier: '', offset: '0' };
}

export interface CgpaDraft {
  readonly cgpa: string;
  readonly settings: CgpaSettings;
}

export interface CgpaResult {
  readonly cgpa: number;
  readonly formula: CgpaFormulaId;
  /** The formula's multiplier and offset. */
  readonly numbers: CgpaFormula;
  readonly percentage: number;
  readonly rounded: boolean;
}

/** What the page shows: a prompt while something is missing, or the percentage. */
export type CgpaOutcome =
  | { readonly kind: 'enter-cgpa' }
  | { readonly kind: 'choose-formula' }
  | { readonly kind: 'result'; readonly result: CgpaResult };

export type CgpaPlan =
  | { readonly ok: true; readonly outcome: CgpaOutcome }
  | { readonly ok: false; readonly problems: CgpaProblems };

function isFormula(value: string): value is CgpaFormulaId {
  return (CGPA_FORMULA_IDS as readonly string[]).includes(value);
}

/**
 * The percentage, or what to fix. The fields check the numbers first; the engine then says
 * which CGPAs the formula can convert (CGPA_OUT_OF_RANGE, shown at the CGPA) or that a formula
 * of one's own converts none (shown at its numbers).
 */
export function planCgpa(draft: CgpaDraft): CgpaPlan {
  const { settings } = draft;
  const problems: CgpaProblems = {};
  const cgpa = readNumberField(CGPA_INPUT, draft.cgpa);
  if (!cgpa.ok) problems.cgpa = cgpa.problem;
  const custom = settings.formula === 'custom';
  let numbers: CgpaFormula | null = null;
  if (custom) {
    const multiplier = readNumberField(CGPA_FIELDS.multiplier, settings.multiplier);
    const offset = readNumberField(CGPA_FIELDS.offset, settings.offset);
    if (!multiplier.ok) problems.multiplier = multiplier.problem;
    else if (multiplier.value === null) problems.multiplier = { kind: 'required' };
    if (!offset.ok) problems.offset = offset.problem;
    if (multiplier.ok && multiplier.value !== null && offset.ok) {
      numbers = { multiplier: multiplier.value, offset: offset.value ?? 0 };
    }
  } else if (isFormula(settings.formula)) {
    numbers = CGPA_FORMULAS[settings.formula];
  }
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  if (!cgpa.ok || cgpa.value === null) return { ok: true, outcome: { kind: 'enter-cgpa' } };
  if (numbers === null || !isFormula(settings.formula)) {
    return { ok: true, outcome: { kind: 'choose-formula' } };
  }
  const job: CgpaJob =
    settings.formula === 'custom'
      ? { cgpa: cgpa.value, formula: 'custom', ...numbers }
      : { cgpa: cgpa.value, formula: settings.formula };
  const converted = cgpaToPercentage(job);
  if (!converted.ok) {
    const { error } = converted;
    if (error.code === 'CGPA_OUT_OF_RANGE' || error.details?.field === 'cgpa') {
      return { ok: false, problems: { cgpa: { kind: 'error', error } } };
    }
    // Only a formula of one's own can convert no CGPA at all: its numbers are what to change.
    return {
      ok: false,
      problems: { multiplier: { kind: 'cgpaFormula' }, offset: { kind: 'cgpaFormula' } },
    };
  }
  return {
    ok: true,
    outcome: {
      kind: 'result',
      result: {
        cgpa: cgpa.value,
        formula: settings.formula,
        numbers,
        ...converted.value,
      },
    },
  };
}

/** Up to four decimal places, as the numbers were typed, in the page's language. */
function decimal(text: WorkspaceText, value: number, digits: number): string {
  return new Intl.NumberFormat(text.locale, { maximumFractionDigits: digits }).format(value);
}

/** The sum with the CGPA in it, such as "(7.05 − 0.75) × 10". */
function expression(text: WorkspaceText, result: CgpaResult): string {
  const cgpa = decimal(text, result.cgpa, CGPA_LIMITS.maxDecimals);
  const { multiplier, offset } = result.numbers;
  const times = decimal(text, multiplier, CGPA_LIMITS.maxDecimals);
  if (result.formula === 'subtract-0-75-multiply-10') {
    return `(${cgpa} − ${decimal(text, 0.75, 2)}) × ${times}`;
  }
  const product = `${cgpa} × ${times}`;
  if (offset === 0) return product;
  const amount = decimal(text, Math.abs(offset), CGPA_LIMITS.maxDecimals);
  return `${product} ${offset < 0 ? '−' : '+'} ${amount}`;
}

export interface CgpaView {
  /** The formula chosen. */
  readonly caption: string;
  /** "66.98 %". */
  readonly headline: string;
  /** "7.05 × 9.5 = 66.98 %". */
  readonly working: string;
  readonly rounded: boolean;
}

export function cgpaView(text: WorkspaceText, result: CgpaResult): CgpaView {
  const copy = text.messages.calculator.cgpa;
  const percentage = decimal(text, result.percentage, 2);
  return {
    caption: copy.formulas[result.formula],
    headline: text.format(copy.percentage, { percentage }),
    working: text.format(copy.working, { expression: expression(text, result), percentage }),
    rounded: result.rounded,
  };
}
