/**
 * JPG to PDF and Merge PDF (AGENTS.md §5, §7, ADR-0068): tools that make one PDF from several
 * files, in the order people give them. JPG to PDF puts one photo on each page, on A4 or Letter
 * or on pages the size of the photos, inside margins, under an optional size limit.
 */
import { PDF_LIMITS } from '@formtools/shared/constants';
import { PDF_PAGE_SIZES, type ToolDefaults } from '@formtools/shared/tools';
import { maxBytesForKb } from '@formtools/shared/units';
import type { ImagesToPdfJob } from '@formtools/tool-engine/pdf/from-images';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { fieldText, KB_FIELDS } from './size-settings';

export type JpgToPdfDefaults = Extract<ToolDefaults, { readonly engine: 'jpg-to-pdf' }>;

export const JPG_TO_PDF_FIELDS = {
  pageSize: { kind: 'choice', param: 'page', options: PDF_PAGE_SIZES },
  marginMm: { kind: 'number', param: 'margin', min: 0, max: PDF_LIMITS.maxMarginMm, whole: false },
  maxKb: KB_FIELDS.maxKb,
} as const satisfies FieldSpecs;

export type JpgToPdfSettings = FieldValues<typeof JPG_TO_PDF_FIELDS>;
export type JpgToPdfProblems = FieldProblems<typeof JPG_TO_PDF_FIELDS>;

export function jpgToPdfDefaults(defaults: JpgToPdfDefaults): JpgToPdfSettings {
  return {
    pageSize: defaults.pageSize,
    marginMm: fieldText(defaults.marginMm),
    maxKb: fieldText(defaults.maxKb),
  };
}

export type JpgToPdfPlan =
  | { readonly ok: true; readonly job: ImagesToPdfJob }
  | { readonly ok: false; readonly problems: JpgToPdfProblems };

/** The margin is needed (0 for none); without a size limit, any size will do. */
export function planJpgToPdf(settings: JpgToPdfSettings): JpgToPdfPlan {
  const problems: JpgToPdfProblems = {};
  const margin = readNumberField(JPG_TO_PDF_FIELDS.marginMm, settings.marginMm);
  if (!margin.ok) problems.marginMm = margin.problem;
  else if (margin.value === null) problems.marginMm = { kind: 'required' };
  const maxKb = readNumberField(JPG_TO_PDF_FIELDS.maxKb, settings.maxKb);
  if (!maxKb.ok) problems.maxKb = maxKb.problem;
  if (!margin.ok || margin.value === null || !maxKb.ok) return { ok: false, problems };
  return {
    ok: true,
    job: {
      pageSize: settings.pageSize,
      marginMm: margin.value,
      range: maxKb.value === null ? null : { minBytes: 0, maxBytes: maxBytesForKb(maxKb.value) },
    },
  };
}

/** Merge PDF has no settings: its result changes only with the files and their order. */
export const MERGE_SETTINGS_KEY = 'merge';
