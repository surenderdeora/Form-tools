/**
 * Exam, passport and visa presets as choices in the tools (ADR-0071): which published specs each
 * tool can make (chosen on the server and embedded in the page), how the picker finds them, and
 * the dimension and format fields a chosen spec sets in every workspace.
 */
import { PRESET_CHOICES } from '@formtools/shared/constants';
import { LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { pickLocalized } from '@formtools/shared/schemas/common';
import type {
  PresetKind,
  PresetSpec,
  PublicPreset,
  SpecKind,
} from '@formtools/shared/schemas/presets';
import type { ToolSlug } from '@formtools/shared/tools';
import type { LengthUnit } from '@formtools/shared/units';
import { meaningfulTokens, normalizeSearchText, tokenize, wordMatches } from '../search';
import {
  fieldText,
  readDimensions,
  type DimensionProblems,
  type Dimensions,
} from './size-settings';

/** The numbers of a spec that the tools set their fields from. */
export type PresetChoiceSpec = Omit<PresetSpec, 'notes' | 'background'>;

export interface PresetChoice {
  /** `{preset slug}.{number of the spec, from 1}`, as the address keeps it. */
  readonly key: string;
  /** The preset's name and the kind of file, in the page's locale. */
  readonly label: string;
  /**
   * What the picker searches, normalized: names in every locale, body, country, the kind of
   * preset and of file, and the other words people use for those.
   */
  readonly terms: string;
  readonly spec: PresetChoiceSpec;
  /** The preset's page, in the page's locale. */
  readonly href: string;
  /** The day its requirements were checked against the official source, for reading. */
  readonly verified: string;
}

/** The query-string name of the chosen preset. */
export const PRESET_PARAM = 'preset';

/** Most choices the picker lists at once (its live region announces the count). */
export const PRESET_PICKER_LIMIT = 50;

/**
 * Other words people type for each kind of preset and file, in English, Hinglish and Hindi
 * (AGENTS.md §6), beside the kind's name in the page's language. Prefixes match while typing, so
 * "angu" finds angutha.
 */
const PRESET_KIND_SEARCH_TERMS: Readonly<Record<PresetKind, readonly string[]>> = {
  exam: ['exam', 'pariksha', 'परीक्षा'],
  passport: ['passport', 'पासपोर्ट'],
  visa: ['visa', 'वीज़ा'],
};
const SPEC_KIND_SEARCH_TERMS: Readonly<Record<SpecKind, readonly string[]>> = {
  photo: ['photo', 'photograph', 'pic', 'tasveer', 'tasvir', 'फ़ोटो', 'तस्वीर'],
  signature: ['signature', 'sign', 'hastakshar', 'dastakhat', 'सिग्नेचर', 'हस्ताक्षर'],
  'thumb-impression': [
    'thumb',
    'impression',
    'angutha',
    'anguthe',
    'angootha',
    'nishan',
    'अंगूठा',
    'अंगूठे',
    'निशान',
  ],
  'handwritten-declaration': ['handwritten', 'declaration', 'ghoshna', 'ghoshana', 'घोषणा'],
  document: ['document', 'pdf', 'certificate', 'dastavez', 'dastavej', 'दस्तावेज़'],
};

type ChoiceFilter = (spec: PresetSpec, preset: PublicPreset) => boolean;

/** Files made of ink on paper, which the signature resizer cleans up. */
const INK_KINDS: readonly SpecKind[] = ['signature', 'thumb-impression', 'handwritten-declaration'];

function isImage(spec: PresetSpec): boolean {
  return spec.formats.some((format) => format !== 'pdf');
}

/** The specs each tool with `examPresets` can make (ADR-0071). */
export const PRESET_CHOICE_FILTERS: Readonly<Partial<Record<ToolSlug, ChoiceFilter>>> = {
  'resize-image-to-kb': (spec) => isImage(spec) && spec.maxKb !== null,
  'photo-resizer': (spec) => spec.kind === 'photo' && isImage(spec) && spec.maxKb !== null,
  'signature-resizer': (spec) =>
    INK_KINDS.includes(spec.kind) && isImage(spec) && spec.maxKb !== null,
  'increase-image-size-kb': (spec) => isImage(spec) && spec.minKb !== null,
  'image-size-checker': isImage,
  'compress-pdf': (spec) => spec.formats.includes('pdf') && spec.maxKb !== null,
  // The passport photo maker makes exactly the size a spec gives, so it is offered only that.
  'passport-photo-maker': (spec, preset) =>
    preset.kind !== 'exam' && spec.kind === 'photo' && isImage(spec) && presetPixels(spec) !== null,
};

export interface PresetChoiceText {
  readonly locale: Locale;
  /** "Photo", "Signature", … in the page's locale. */
  readonly specKinds: Readonly<Record<SpecKind, string>>;
  /** A choice's label from the preset's name and the kind of file. */
  readonly label: (name: string, kind: string) => string;
  /** The kind of file with its number, for presets that ask for two files of one kind. */
  readonly numbered: (kind: string, number: number) => string;
  /** The preset's page, in the page's locale. */
  readonly href: (preset: PublicPreset) => string;
  /** A day for reading, in the page's locale. */
  readonly day: (day: string) => string;
}

/**
 * The name of a spec's kind of file, numbered when its preset asks for more than one file of that
 * kind ("Photo 2"), as pickers and preset pages name it.
 */
export function specKindLabel(
  specs: readonly PresetSpec[],
  spec: PresetSpec,
  text: Pick<PresetChoiceText, 'specKinds' | 'numbered'>,
): string {
  const sameKind = specs.filter((other) => other.kind === spec.kind);
  const name = text.specKinds[spec.kind];
  return sameKind.length > 1 ? text.numbered(name, sameKind.indexOf(spec) + 1) : name;
}

/** The numbers of a spec the tools use, without its text. */
export function choiceSpecOf(spec: PresetSpec): PresetChoiceSpec {
  return {
    kind: spec.kind,
    formats: spec.formats,
    minKb: spec.minKb,
    maxKb: spec.maxKb,
    widthPx: spec.widthPx,
    heightPx: spec.heightPx,
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
    dpi: spec.dpi,
  };
}

/** A choice's key: the preset's slug and the number of the spec, from 1 (`ssc-cgl.2`). */
export function presetChoiceKey(slug: string, index: number): string {
  return `${slug}.${String(index + 1)}`;
}

/** The published specs `tool` can make, as picker choices sorted by label. */
export function presetChoices(
  tool: ToolSlug,
  presets: readonly PublicPreset[],
  text: PresetChoiceText,
): PresetChoice[] {
  const filter = PRESET_CHOICE_FILTERS[tool];
  if (filter === undefined) return [];
  const choices: PresetChoice[] = [];
  for (const preset of presets) {
    const names = LOCALES.flatMap((locale) => [
      preset.name[locale] ?? '',
      preset.conductingBody[locale] ?? '',
    ]);
    preset.specs.forEach((spec, index) => {
      if (!filter(spec, preset)) return;
      const kind = specKindLabel(preset.specs, spec, text);
      choices.push({
        key: presetChoiceKey(preset.slug, index),
        label: text.label(pickLocalized(preset.name, text.locale), kind),
        terms: normalizeSearchText(
          [
            ...names,
            preset.country ?? '',
            kind,
            ...PRESET_KIND_SEARCH_TERMS[preset.kind],
            ...SPEC_KIND_SEARCH_TERMS[spec.kind],
          ].join(' '),
        ),
        spec: choiceSpecOf(spec),
        href: text.href(preset),
        verified: text.day(preset.verifiedOn),
      });
    });
  }
  const collator = new Intl.Collator(LOCALE_META[text.locale].intlLocale);
  return choices.sort((a, b) => collator.compare(a.label, b.label));
}

/**
 * The choices whose label or terms hold every word typed that says something (Hinglish fillers
 * such as "ka" are left out), in their order; all of them when nothing is typed. One letter
 * already narrows the list, since the picker filters as people type.
 */
export function findPresetChoices(
  choices: readonly PresetChoice[],
  query: string,
): readonly PresetChoice[] {
  const tokens = meaningfulTokens(tokenize(query));
  if (tokens.length === 0) return choices.slice(0, PRESET_PICKER_LIMIT);
  return choices
    .filter((choice) => {
      const words = tokenize(`${choice.label} ${choice.terms}`);
      return tokens.every((token) => words.some((word) => wordMatches(word, token, 1)));
    })
    .slice(0, PRESET_PICKER_LIMIT);
}

export interface PresetDimensions {
  readonly unit: LengthUnit;
  readonly width: string;
  readonly height: string;
  readonly dpi: string;
  /** Both sides are given, so the file must have exactly this size. */
  readonly exact: boolean;
}

/**
 * The dimension fields a spec sets: its pixels when it gives them; otherwise its size in mm at
 * its DPI, or at `PRESET_CHOICES.dpiFallback` when it states none and `dpiFallback` allows it
 * (making a file needs pixels; checking one does not, so the checker skips the size instead).
 */
export function presetDimensions(
  spec: PresetChoiceSpec,
  options: { readonly dpiFallback: boolean },
): PresetDimensions {
  if (spec.widthPx !== null || spec.heightPx !== null) {
    return {
      unit: 'px',
      width: fieldText(spec.widthPx),
      height: fieldText(spec.heightPx),
      dpi: fieldText(spec.dpi),
      exact: spec.widthPx !== null && spec.heightPx !== null,
    };
  }
  const dpi = spec.dpi ?? (options.dpiFallback ? PRESET_CHOICES.dpiFallback : null);
  if ((spec.widthMm !== null || spec.heightMm !== null) && dpi !== null) {
    return {
      unit: 'mm',
      width: fieldText(spec.widthMm),
      height: fieldText(spec.heightMm),
      dpi: fieldText(dpi),
      exact: spec.widthMm !== null && spec.heightMm !== null,
    };
  }
  return { unit: 'px', width: '', height: '', dpi: fieldText(spec.dpi), exact: false };
}

/**
 * The pixels and DPI of a spec's photo (its sides in pixels, or its millimetres at its DPI or at
 * `PRESET_CHOICES.dpiFallback`), or null when the size cannot be made: below 1 pixel or over the
 * largest side the tools make.
 */
export function presetPixels(spec: PresetChoiceSpec): Dimensions | null {
  const problems: DimensionProblems = {};
  const dimensions = readDimensions(presetDimensions(spec, { dpiFallback: true }), problems);
  return Object.keys(problems).length === 0 ? dimensions : null;
}

/** The image format to make for a spec: JPG when it accepts JPG, which reaches sizes best. */
export function presetImageFormat(spec: PresetChoiceSpec): 'jpeg' | 'png' {
  return spec.formats.includes('jpeg') || !spec.formats.includes('png') ? 'jpeg' : 'png';
}

/** Whether every field a preset sets still has the value it set. */
export function followsPreset<V extends object>(values: V, preset: Partial<V>): boolean {
  return (Object.keys(preset) as (keyof V)[]).every((name) => values[name] === preset[name]);
}
