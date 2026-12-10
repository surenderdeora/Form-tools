/**
 * The image size checker (AGENTS.md §5, ADR-0065): what a form asks of a file (size in KB,
 * pixels, DPI, format), the engine requirements made from it, what the result shows, and the one
 * tool that fixes everything the file failed, opened with the same requirements in its address.
 */
import type { ToolSlug } from '@formtools/shared/tools';
import {
  KB_MAX_FACTOR,
  KB_MIN_FACTOR,
  maxBytesForKb,
  minBytesForKb,
} from '@formtools/shared/units';
import { KIND_LABELS, type ImageKind } from '@formtools/tool-engine/core/detect';
import type { ImageInfo } from '@formtools/tool-engine/image/inspect';
import type {
  ImageCheck,
  ImageRequirements,
  ImageVerdict,
} from '@formtools/tool-engine/image/verdict';
import { CONVERT_FIELDS } from './convert';
import { DPI_FIELDS } from './dpi';
import { readNumberField, type FieldProblems, type FieldSpecs, type FieldValues } from './fields';
import { IMAGE_TARGET_FIELDS } from './image-target';
import { presetDimensions, type PresetChoiceSpec } from './preset-choices';
import {
  DIMENSION_FIELDS,
  fieldText,
  KB_FIELDS,
  readDimensions,
  readKbRange,
} from './size-settings';
import type { WorkspaceText } from './text';
import { verdictParts } from './verdict';
import { sizeFacts, type FixLink, type ItemView, type ViewOf } from './view';

/** The formats a form may ask for; "any" checks no format. */
export const CHECK_FORMATS = ['any', 'jpeg', 'png', 'jpeg-png'] as const;
export type CheckFormat = (typeof CHECK_FORMATS)[number];

/** The formats each choice accepts; null accepts every image format. */
export const CHECK_FORMAT_KINDS: Readonly<Record<CheckFormat, readonly ImageKind[] | null>> = {
  any: null,
  jpeg: ['jpeg'],
  png: ['png'],
  'jpeg-png': ['jpeg', 'png'],
};

export const SIZE_CHECK_FIELDS = {
  ...KB_FIELDS,
  ...DIMENSION_FIELDS,
  format: { kind: 'choice', param: 'fmt', options: CHECK_FORMATS },
} as const satisfies FieldSpecs;

export type SizeCheckSettings = FieldValues<typeof SIZE_CHECK_FIELDS>;
export type SizeCheckProblems = FieldProblems<typeof SIZE_CHECK_FIELDS>;

/** Nothing is checked until people enter what the form asks for. */
export const SIZE_CHECK_DEFAULTS: SizeCheckSettings = {
  maxKb: '',
  minKb: '',
  width: '',
  height: '',
  unit: 'px',
  dpi: '',
  format: 'any',
};

/**
 * What a chosen exam, passport or visa spec asks of a file (ADR-0071). A size in mm without a
 * DPI is not checked: pixels follow from it only at a DPI the spec does not state.
 */
export function sizeCheckFromPreset(spec: PresetChoiceSpec): SizeCheckSettings {
  const size = presetDimensions(spec, { dpiFallback: false });
  const jpeg = spec.formats.includes('jpeg');
  const png = spec.formats.includes('png');
  return {
    maxKb: fieldText(spec.maxKb),
    minKb: fieldText(spec.minKb),
    unit: size.unit,
    width: size.width,
    height: size.height,
    dpi: size.dpi,
    format: jpeg && png ? 'jpeg-png' : jpeg ? 'jpeg' : png ? 'png' : 'any',
  };
}

export type SizeCheckPlan =
  | { readonly ok: true; readonly requirements: ImageRequirements }
  | { readonly ok: false; readonly problems: SizeCheckProblems };

/** The requirements the settings state, or what to fix first. Every field is optional. */
export function planSizeCheck(settings: SizeCheckSettings): SizeCheckPlan {
  const problems: SizeCheckProblems = {};
  const range = readKbRange(settings, problems, { max: false, min: false });
  const { width, height, dpi } = readDimensions(settings, problems);
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  return {
    ok: true,
    requirements: { formats: CHECK_FORMAT_KINDS[settings.format], range, width, height, dpi },
  };
}

/** A checked file: what the engine read from its bytes, and the settings it was checked with. */
export interface SizeCheckOutput {
  readonly verdict: ImageVerdict;
  readonly settings: SizeCheckSettings;
}

/** A report holds no files of its own. */
export function sizeCheckBlobs(): readonly Blob[] {
  return [];
}

/** The tools the checker sends people to. */
export const FIX_TOOLS = [
  'photo-resizer',
  'resize-image-to-kb',
  'increase-image-size-kb',
  'change-image-dpi',
  'image-converter',
] as const satisfies readonly ToolSlug[];
export type FixTool = (typeof FIX_TOOLS)[number];

/** What the checker needs of a tool it sends people to. */
export interface FixToolInfo {
  /** Name and address in the page's locale. */
  readonly name: string;
  readonly href: string;
  /** The maximum in KB the tool starts at, or null when it has no size fields. */
  readonly maxKb: number | null;
}

export type FixTools = Readonly<Record<FixTool, FixToolInfo>>;

/** The table of every fix tool, each described by `info`. */
export function fixToolTable(info: (tool: FixTool) => FixToolInfo): FixTools {
  // Every tool is set in the loop, so the table is complete when it is returned.
  const table = {} as Record<FixTool, FixToolInfo>;
  for (const tool of FIX_TOOLS) table[tool] = info(tool);
  return table;
}

export interface Fix {
  readonly tool: FixTool;
  /** The requirements as the tool's own query parameters. */
  readonly query: string;
}

type BytesCheck = Extract<ImageCheck, { readonly kind: 'bytes' }>;

function isBytesCheck(check: ImageCheck): check is BytesCheck {
  return check.kind === 'bytes';
}

/** PNG only when the form asks for PNG alone; otherwise JPG, which the tools make by default. */
function outputFormat(format: CheckFormat): 'jpeg' | 'png' {
  return format === 'png' ? 'png' : 'jpeg';
}

/**
 * The smallest whole KB maximum that holds a minimum of `minKb` (1 KB = 1024 bytes for minimums,
 * 1000 for maximums), or null when there is no minimum or `toolMaxKb` holds it already.
 */
export function maxKbHolding(minKb: string, toolMaxKb: number | null): number | null {
  const min = readNumberField(KB_FIELDS.minKb, minKb);
  if (!min.ok || min.value === null) return null;
  const minBytes = minBytesForKb(min.value);
  if (toolMaxKb !== null && maxBytesForKb(toolMaxKb) >= minBytes) return null;
  return Math.ceil(minBytes / KB_MAX_FACTOR);
}

/**
 * Every requirement for the tools that aim at a size. Empty fields are written too, so the tool
 * drops its own defaults (the photo resizer starts at 20–50 KB), except the maximum, which those
 * tools need: without one in the form, the tool keeps its own (`toolMaxKb`), raised just enough
 * to hold the form's minimum.
 */
function targetQuery(settings: SizeCheckSettings, toolMaxKb: number | null): string {
  const fields = IMAGE_TARGET_FIELDS;
  const query = new URLSearchParams();
  const maxKb = settings.maxKb.trim();
  const raised = maxKbHolding(settings.minKb, toolMaxKb);
  if (maxKb !== '') query.set(fields.maxKb.param, maxKb);
  else if (raised !== null) query.set(fields.maxKb.param, String(raised));
  query.set(fields.minKb.param, settings.minKb.trim());
  query.set(fields.width.param, settings.width.trim());
  query.set(fields.height.param, settings.height.trim());
  query.set(fields.unit.param, settings.unit);
  query.set(fields.dpi.param, settings.dpi.trim());
  query.set(fields.format.param, outputFormat(settings.format));
  if (settings.width.trim() !== '' || settings.height.trim() !== '') {
    // Pixels a form names are kept exactly, enlarging a smaller photo if it has to.
    query.set(fields.lockDimensions.param, '1');
    query.set(fields.allowUpscale.param, '1');
  }
  return query.toString();
}

function convertQuery(settings: SizeCheckSettings): string {
  return new URLSearchParams([
    [CONVERT_FIELDS.format.param, outputFormat(settings.format)],
    [CONVERT_FIELDS.dpi.param, settings.dpi.trim()],
  ]).toString();
}

function dpiQuery(settings: SizeCheckSettings): string {
  return new URLSearchParams([[DPI_FIELDS.dpi.param, settings.dpi.trim()]]).toString();
}

/**
 * The tool that fixes everything that failed, or null when nothing did. A wrong DPI alone needs
 * only the new number, which keeps every pixel; a wrong format with nothing asked of the size
 * needs the converter; anything else needs a tool that aims at the size, which writes the format
 * and DPI as well: the photo resizer for pixels, otherwise the tool that makes a file smaller or
 * larger in KB. `tools` gives the maximum each of those starts at.
 */
export function fixFor(
  checks: readonly ImageCheck[],
  settings: SizeCheckSettings,
  tools: FixTools,
): Fix | null {
  const failed = new Set(checks.filter((check) => !check.ok).map((check) => check.kind));
  if (failed.size === 0) return null;
  if (failed.size === 1 && failed.has('dpi')) {
    return { tool: 'change-image-dpi', query: dpiQuery(settings) };
  }
  const sized = checks.some((check) => check.kind !== 'format' && check.kind !== 'dpi');
  if (!sized) return { tool: 'image-converter', query: convertQuery(settings) };
  const bytes = checks.find(isBytesCheck);
  const tooSmall = bytes !== undefined && bytes.actual < bytes.expected.minBytes;
  let tool: FixTool = tooSmall ? 'increase-image-size-kb' : 'resize-image-to-kb';
  if (failed.has('width') || failed.has('height')) tool = 'photo-resizer';
  return { tool, query: targetQuery(settings, tools[tool].maxKb) };
}

/** Size in KB and bytes, pixels, DPI (or that the file states none) and format. */
function checkFacts(text: WorkspaceText, info: ImageInfo): string[] {
  const { result } = text.messages;
  const { density } = info;
  let dpi = result.noDpi;
  if (density !== null) {
    dpi =
      density.x === density.y
        ? text.format(result.dpi, { dpi: text.number(density.x) })
        : text.format(result.dpiPair, { x: text.number(density.x), y: text.number(density.y) });
  }
  return [
    ...sizeFacts(text, info.bytes),
    text.format(result.pixels, {
      width: text.number(info.width),
      height: text.number(info.height),
    }),
    dpi,
    KIND_LABELS[info.kind],
  ];
}

/** A KB limit as it was typed, or null when its field is empty. */
function typedKb(value: string): number | null {
  const read = readNumberField(KB_FIELDS.maxKb, value);
  return read.ok ? read.value : null;
}

/**
 * A size that only one way of counting KB accepts: portals count 1 KB as 1000 or as 1024 bytes,
 * and the strictest reading decides (AGENTS.md §7). The limits are read as typed, because the
 * bytes of a minimum are rounded up.
 */
function kbReadingText(
  text: WorkspaceText,
  check: BytesCheck,
  settings: SizeCheckSettings,
): string | null {
  const copy = text.messages.notices.check;
  const { actual, expected } = check;
  const bytes = text.number(actual);
  const maxKb = typedKb(settings.maxKb);
  if (maxKb !== null && actual > expected.maxBytes) {
    return actual <= maxBytesForKb(maxKb, KB_MIN_FACTOR)
      ? text.format(copy.kbMax, {
          bytes,
          kb: text.number(maxKb),
          max: text.number(expected.maxBytes),
        })
      : null;
  }
  const minKb = typedKb(settings.minKb);
  if (minKb !== null && actual < expected.minBytes) {
    return actual >= minBytesForKb(minKb, KB_MAX_FACTOR)
      ? text.format(copy.kbMin, {
          bytes,
          kb: text.number(minKb),
          min: text.number(expected.minBytes),
        })
      : null;
  }
  return null;
}

/** A photo stored turned, with an Exif note that shows it upright, which some portals ignore. */
function orientationText(text: WorkspaceText, info: ImageInfo): string | null {
  const copy = text.messages.notices.check;
  if (info.orientation === 1) return null;
  // Orientations 5–8 turn the picture a quarter: it is stored with width and height swapped.
  return info.orientation >= 5
    ? text.format(copy.sideways, {
        width: text.number(info.height),
        height: text.number(info.width),
      })
    : copy.turned;
}

function checkNotices(
  text: WorkspaceText,
  verdict: ImageVerdict,
  settings: SizeCheckSettings,
): string[] {
  const notices: string[] = [];
  if (verdict.checks.length === 0) {
    notices.push(
      text.format(text.messages.notices.check.noRequirements, {
        settings: text.messages.settings.checkTitle,
      }),
    );
  }
  const bytes = verdict.checks.find(isBytesCheck);
  const reading = bytes === undefined ? null : kbReadingText(text, bytes, settings);
  if (reading !== null) notices.push(reading);
  const orientation = orientationText(text, verdict.info);
  if (orientation !== null) notices.push(orientation);
  return notices;
}

/** The fix as the result shows it: "Fix it with Photo Resizer", opening the tool's settings. */
function fixLink(text: WorkspaceText, tools: FixTools, fix: Fix): FixLink {
  const tool = tools[fix.tool];
  return {
    label: text.format(text.messages.actions.fixWith, { tool: tool.name }),
    href: fix.query === '' ? tool.href : `${tool.href}?${fix.query}`,
  };
}

/** What the result shows of a checked file, with links to the tools in `tools`. */
export function sizeCheckView(tools: FixTools): ViewOf<SizeCheckOutput> {
  return (output: SizeCheckOutput, text: WorkspaceText): ItemView => {
    const { verdict, settings } = output;
    const fix = fixFor(verdict.checks, settings, tools);
    return {
      files: [],
      preview: null,
      facts: checkFacts(text, verdict.info),
      verdict: verdictParts(verdict.checks),
      notices: checkNotices(text, verdict, settings),
      ...(fix === null ? {} : { fix: fixLink(text, tools, fix) }),
    };
  };
}
