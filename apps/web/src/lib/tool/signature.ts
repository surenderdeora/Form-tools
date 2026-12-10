/**
 * The signature resizer (AGENTS.md §5, §7, ADR-0064): its settings, the defaults a page or size
 * preset gives it, the engine job the settings make, and what its results show. The ink level
 * is found for each picture unless people set one.
 */
import { SIGNATURE_LIMITS } from '@formtools/shared/constants';
import {
  IMAGE_OUTPUT_FORMATS,
  type SizePresetPage,
  type ToolDefaults,
} from '@formtools/shared/tools';
import type { ByteRange } from '@formtools/shared/units';
import type { SignatureJob, SignatureResult } from '@formtools/tool-engine/image/signature';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { imageView, toImageOutput, type ImageOutput } from './image-output';
import { presetDimensions, presetImageFormat, type PresetChoiceSpec } from './preset-choices';
import {
  DIMENSION_FIELDS,
  fieldText,
  KB_FIELDS,
  readDimensions,
  readKbRange,
} from './size-settings';
import type { WorkspaceText } from './text';
import type { ItemView } from './view';

export type SignatureDefaults = Extract<ToolDefaults, { readonly engine: 'signature' }>;

export const SIGNATURE_FIELDS = {
  ...KB_FIELDS,
  ...DIMENSION_FIELDS,
  format: { kind: 'choice', param: 'fmt', options: IMAGE_OUTPUT_FORMATS },
  threshold: {
    kind: 'number',
    param: 'ink',
    min: 0,
    max: SIGNATURE_LIMITS.maxThreshold,
    whole: true,
  },
  paddingPx: {
    kind: 'number',
    param: 'pad',
    min: 0,
    max: SIGNATURE_LIMITS.maxPaddingPx,
    whole: true,
  },
} as const satisfies FieldSpecs;

export type SignatureSettings = FieldValues<typeof SIGNATURE_FIELDS>;
export type SignatureProblems = FieldProblems<typeof SIGNATURE_FIELDS>;

/** The settings a page starts with: the tool's defaults, then its size preset if it has one. */
export function signatureDefaults(
  defaults: SignatureDefaults,
  preset: SizePresetPage | null,
): SignatureSettings {
  return {
    maxKb: fieldText(preset?.maxKb ?? defaults.maxKb),
    minKb: fieldText(preset === null ? defaults.minKb : preset.minKb),
    width: fieldText(preset?.width ?? defaults.width),
    height: fieldText(preset?.height ?? defaults.height),
    unit: 'px',
    dpi: fieldText(defaults.dpi),
    format: defaults.format,
    threshold: fieldText(defaults.threshold),
    paddingPx: fieldText(defaults.paddingPx),
  };
}

/** The fields a chosen signature, thumb impression or declaration spec sets (ADR-0071). */
export function signatureFromPreset(spec: PresetChoiceSpec): Partial<SignatureSettings> {
  const size = presetDimensions(spec, { dpiFallback: true });
  return {
    ...(spec.maxKb === null ? {} : { maxKb: fieldText(spec.maxKb) }),
    minKb: fieldText(spec.minKb),
    unit: size.unit,
    width: size.width,
    height: size.height,
    dpi: size.dpi,
    format: presetImageFormat(spec),
  };
}

export type SignaturePlan =
  | { readonly ok: true; readonly job: SignatureJob; readonly range: ByteRange }
  | { readonly ok: false; readonly problems: SignatureProblems };

/** The engine job for the settings, or what to fix first. */
export function planSignature(settings: SignatureSettings): SignaturePlan {
  const problems: SignatureProblems = {};
  const range = readKbRange(settings, problems, { max: true, min: false });
  const { width, height, dpi } = readDimensions(settings, problems);
  const threshold = readNumberField(SIGNATURE_FIELDS.threshold, settings.threshold);
  if (!threshold.ok) problems.threshold = threshold.problem;
  const paddingPx = readPadding(settings.paddingPx, width, height, problems);
  if (range === null || !threshold.ok || paddingPx === null || Object.keys(problems).length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    range,
    job: {
      crop: null,
      threshold: threshold.value,
      paddingPx,
      width,
      height,
      format: settings.format,
      range,
      // Unused: with a size range the engine searches for the quality itself.
      quality: 1,
      dpi,
    },
  };
}

/** The padding in pixels. It must leave room for the ink inside the width and height. */
function readPadding(
  text: string,
  width: number | null,
  height: number | null,
  problems: SignatureProblems,
): number | null {
  const read = readNumberField(SIGNATURE_FIELDS.paddingPx, text);
  if (!read.ok) {
    problems.paddingPx = read.problem;
    return null;
  }
  if (read.value === null) {
    problems.paddingPx = { kind: 'required' };
    return null;
  }
  const side = Math.min(width ?? Infinity, height ?? Infinity);
  const most = Math.min(SIGNATURE_LIMITS.maxPaddingPx, Math.floor((side - 1) / 2));
  if (read.value > most) {
    problems.paddingPx = { kind: 'range', min: 0, max: most, whole: true };
    return null;
  }
  return read.value;
}

export interface SignatureOutput extends ImageOutput {
  /** The ink level used, and whether the engine chose it. */
  readonly threshold: number;
  readonly automatic: boolean;
}

export function toSignatureOutput(result: SignatureResult, tool: string): SignatureOutput {
  return {
    ...toImageOutput(result, tool),
    threshold: result.threshold,
    automatic: result.automatic,
  };
}

/** The image result, and the ink level the engine chose so people can adjust it. */
export function signatureView(output: SignatureOutput, text: WorkspaceText): ItemView {
  const view = imageView(output, text);
  if (!output.automatic) return view;
  const chosen = text.format(text.messages.notices.signature.autoInkLevel, {
    level: text.number(output.threshold),
    advanced: text.messages.settings.advanced,
  });
  return { ...view, notices: [...view.notices, chosen] };
}
