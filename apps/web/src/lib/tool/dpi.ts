/**
 * Change image DPI (AGENTS.md §5, §7, ADR-0064): the DPI to write and what each file becomes.
 * JPG and PNG files get the new DPI without being encoded again, so their pixels stay exactly as
 * they were; other formats cannot store one here, so they are saved as JPG with it.
 */
import type { ToolDefaults } from '@formtools/shared/tools';
import { MIME_TYPES } from '@formtools/tool-engine/core/detect';
import type { DensityChange } from '@formtools/tool-engine/image/dpi';
import type { Density } from '@formtools/tool-engine/image/jpeg';
import type { ImageResult } from '@formtools/tool-engine/image/pipeline';
import type { ImageJob } from '@formtools/tool-engine/image/plan';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { imageView, toImageOutput, type ImageOutput } from './image-output';
import { DIMENSION_FIELDS, fieldText } from './size-settings';
import type { WorkspaceText } from './text';
import type { ItemView } from './view';

export type DpiDefaults = Extract<ToolDefaults, { readonly engine: 'image-dpi' }>;

export const DPI_FIELDS = { dpi: DIMENSION_FIELDS.dpi } as const satisfies FieldSpecs;

export type DpiSettings = FieldValues<typeof DPI_FIELDS>;
export type DpiProblems = FieldProblems<typeof DPI_FIELDS>;

export function dpiDefaults(defaults: DpiDefaults): DpiSettings {
  return { dpi: fieldText(defaults.dpi) };
}

export type DpiPlan =
  | {
      readonly ok: true;
      readonly dpi: number;
      /** How a file in a format without a DPI field is saved as JPG with the DPI. */
      readonly conversion: ImageJob;
    }
  | { readonly ok: false; readonly problems: DpiProblems };

/** The DPI to write, or what to fix first. `quality` is the JPG quality of conversions. */
export function planDpi(settings: DpiSettings, quality: number): DpiPlan {
  const read = readNumberField(DPI_FIELDS.dpi, settings.dpi);
  if (!read.ok) return { ok: false, problems: { dpi: read.problem } };
  if (read.value === null) return { ok: false, problems: { dpi: { kind: 'required' } } };
  return {
    ok: true,
    dpi: read.value,
    conversion: {
      crop: null,
      width: null,
      height: null,
      fit: 'fill',
      format: 'jpeg',
      range: null,
      quality,
      lockDimensions: true,
      allowUpscale: false,
      dpi: read.value,
      background: 'white',
    },
  };
}

export interface DpiOutput extends ImageOutput {
  /** Only the DPI was rewritten (with what the original stated), or the file is now a JPG. */
  readonly origin:
    | { readonly kind: 'rewritten'; readonly previous: Density | null }
    | { readonly kind: 'converted' };
}

/** A JPG or PNG whose DPI was rewritten. */
export function rewrittenOutput(change: DensityChange, tool: string): DpiOutput {
  const { info } = change.verdict;
  const result: ImageResult = {
    bytes: change.bytes,
    format: change.kind,
    mime: MIME_TYPES[change.kind],
    size: { width: info.width, height: info.height },
    verdict: change.verdict,
    notices: [],
  };
  return {
    ...toImageOutput(result, tool),
    origin: { kind: 'rewritten', previous: change.previous },
  };
}

/** A file in another format, saved as JPG with the DPI. */
export function convertedOutput(result: ImageResult, tool: string): DpiOutput {
  return { ...toImageOutput(result, tool), origin: { kind: 'converted' } };
}

/** The image result, and what the original stated or why it is now a JPG. */
export function dpiView(output: DpiOutput, text: WorkspaceText): ItemView {
  const view = imageView(output, text);
  return { ...view, notices: [...view.notices, originText(output.origin, text)] };
}

function originText(origin: DpiOutput['origin'], text: WorkspaceText): string {
  const copy = text.messages.notices.dpi;
  if (origin.kind === 'converted') return copy.converted;
  const { previous } = origin;
  if (previous === null) return copy.previousNone;
  const dpi =
    previous.x === previous.y
      ? text.number(previous.x)
      : `${text.number(previous.x)} × ${text.number(previous.y)}`;
  return text.format(copy.previous, { dpi });
}
