/**
 * Passport photo maker (AGENTS.md §5, ADR-0072): a published passport or visa preset is the
 * tool's only setting. Its photo spec gives the shape of the crop box and the photo made from
 * it: the exact pixels (or millimetres at the spec's DPI, 300 when it states none), the byte
 * range and the format. Pure, so every rule is tested without a browser.
 */
import type { ToolDefaults } from '@formtools/shared/tools';
import { minBytesForKb, type ByteRange } from '@formtools/shared/units';
import type { Size } from '@formtools/tool-engine/image/orientation';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import { cropKey, type CropView } from './crop';
import type { FieldSpecs } from './fields';
import {
  presetImageFormat,
  presetPixels,
  type PresetChoice,
  type PresetChoiceSpec,
} from './preset-choices';
import { kbRange } from './size-settings';

export type PassportDefaults = Extract<ToolDefaults, { readonly engine: 'passport-photo' }>;

/** No field: the chosen preset (`preset=` in the address) decides everything. */
export const PASSPORT_FIELDS = {} as const satisfies FieldSpecs;
/** The values of no field. */
export const PASSPORT_SETTINGS: Readonly<Record<string, never>> = {};

/** The fields a chosen preset sets: none, as its spec is read whole by `planPassport`. */
export function passportFromPreset(): Readonly<Record<string, never>> {
  return PASSPORT_SETTINGS;
}

export type PassportPlan =
  | {
      readonly ok: true;
      readonly job: ImageJob;
      /** The photo's pixels when the spec gives both sides; otherwise the box decides. */
      readonly size: Size | null;
    }
  | { readonly ok: false };

/** The bytes the spec allows: its range, at least its minimum, or none (one encode). */
function passportRange(spec: PresetChoiceSpec): ByteRange | null {
  if (spec.maxKb !== null) return kbRange(spec.minKb, spec.maxKb);
  if (spec.minKb === null) return null;
  return { minBytes: minBytesForKb(spec.minKb), maxBytes: Number.POSITIVE_INFINITY };
}

/**
 * The job for the chosen spec, without the box (`cropJob` adds it), or not ok while nothing is
 * chosen. The size is kept exactly, and a box with fewer pixels is enlarged to it.
 */
export function planPassport(
  spec: PresetChoiceSpec | null,
  defaults: PassportDefaults,
): PassportPlan {
  const dimensions = spec === null ? null : presetPixels(spec);
  if (spec === null || dimensions === null) return { ok: false };
  const { width, height, dpi } = dimensions;
  return {
    ok: true,
    size: width !== null && height !== null ? { width, height } : null,
    job: {
      crop: null,
      width,
      height,
      fit: 'cover',
      format: presetImageFormat(spec),
      range: passportRange(spec),
      quality: defaults.quality,
      lockDimensions: width !== null || height !== null,
      allowUpscale: true,
      dpi,
      background: 'white',
    },
  };
}

/** Width ÷ height of the crop box: the photo's when the spec gives both sides, else any. */
export function passportRatio(plan: PassportPlan): number | null {
  return plan.ok && plan.size !== null ? plan.size.width / plan.size.height : null;
}

/** The crop of one photo; `view` is null when the browser cannot show the photo. */
export interface PassportCrop {
  readonly file: File;
  readonly view: CropView | null;
}

/** The queue key of a photo: the preset, the turn and the box; null while one is missing. */
export function passportKey(
  choice: PresetChoice | null,
  plan: PassportPlan,
  crop: PassportCrop | null,
): string | null {
  if (choice === null || !plan.ok || crop === null) return null;
  const preset = `preset=${choice.key}`;
  return crop.view === null ? `${preset}&whole` : cropKey(preset, crop.view);
}
