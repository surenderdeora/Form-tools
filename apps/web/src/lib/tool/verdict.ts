/**
 * The verdict line of a result (AGENTS.md §6): what the file was checked against, read back from
 * its own bytes by the engine, as parts the workspace prints ("20–50 KB · 200 × 230 px · JPG").
 * Width and height merge into one part; a byte range shows its minimum in 1024-byte KB and its
 * maximum in 1000-byte KB, the strictest readings that set it (ADR-0064), and either may be
 * missing (a size checked against a minimum only has no maximum).
 */
import { KIND_LABELS, type FileKind } from '@formtools/tool-engine/core/detect';
import type { ImageCheck } from '@formtools/tool-engine/image/verdict';
import type { PdfCheck } from '@formtools/tool-engine/pdf/verdict';
import { KB_MAX_FACTOR, KB_MIN_FACTOR } from '@formtools/shared/units';
import type { WorkspaceText } from './text';

export type Check = ImageCheck | PdfCheck;

export type Requirement =
  | { readonly kind: 'bytes'; readonly minKb: number | null; readonly maxKb: number | null }
  | { readonly kind: 'pixels'; readonly width: number | null; readonly height: number | null }
  | { readonly kind: 'dpi'; readonly dpi: number }
  | { readonly kind: 'format'; readonly formats: readonly FileKind[] }
  | { readonly kind: 'pages'; readonly pages: number };

export interface VerdictPart {
  readonly ok: boolean;
  readonly requirement: Requirement;
}

/** One decimal at most, never above the true value (so "≥ 20 KB" is never overstated). */
function kbDown(bytes: number, factor: number): number {
  return Math.floor((bytes / factor) * 10) / 10;
}

function partOf(check: Check): VerdictPart | null {
  switch (check.kind) {
    case 'bytes':
      return {
        ok: check.ok,
        requirement: {
          kind: 'bytes',
          minKb:
            check.expected.minBytes > 0 ? kbDown(check.expected.minBytes, KB_MIN_FACTOR) : null,
          maxKb: Number.isFinite(check.expected.maxBytes)
            ? kbDown(check.expected.maxBytes, KB_MAX_FACTOR)
            : null,
        },
      };
    case 'dpi':
      return { ok: check.ok, requirement: { kind: 'dpi', dpi: check.expected } };
    case 'format':
      return { ok: check.ok, requirement: { kind: 'format', formats: check.expected } };
    case 'pages':
      return { ok: check.ok, requirement: { kind: 'pages', pages: check.expected } };
    case 'width':
    case 'height':
      return null;
  }
}

/** The parts of the verdict line, in the order the checks were made. */
export function verdictParts(checks: readonly Check[]): VerdictPart[] {
  const parts: VerdictPart[] = [];
  let pixels: { width: number | null; height: number | null; ok: boolean; at: number } | null =
    null;
  for (const check of checks) {
    if (check.kind === 'width' || check.kind === 'height') {
      pixels ??= { width: null, height: null, ok: true, at: parts.length };
      pixels[check.kind] = check.expected;
      pixels.ok &&= check.ok;
      continue;
    }
    const part = partOf(check);
    if (part !== null) parts.push(part);
  }
  if (pixels !== null) {
    parts.splice(pixels.at, 0, {
      ok: pixels.ok,
      requirement: { kind: 'pixels', width: pixels.width, height: pixels.height },
    });
  }
  return parts;
}

export function requirementText(text: WorkspaceText, requirement: Requirement): string {
  const copy = text.messages.verdict;
  switch (requirement.kind) {
    case 'bytes': {
      const { minKb, maxKb } = requirement;
      if (maxKb === null) return text.format(copy.bytesMin, { min: text.number(minKb ?? 0) });
      return minKb === null
        ? text.format(copy.bytesMax, { max: text.number(maxKb) })
        : text.format(copy.bytesRange, { min: text.number(minKb), max: text.number(maxKb) });
    }
    case 'pixels': {
      const { width, height } = requirement;
      if (width !== null && height !== null) {
        return text.format(copy.pixels, { width: text.number(width), height: text.number(height) });
      }
      if (width !== null) return text.format(copy.width, { width: text.number(width) });
      return text.format(copy.height, { height: text.number(height ?? 0) });
    }
    case 'dpi':
      return text.format(copy.dpi, { dpi: text.number(requirement.dpi) });
    case 'format':
      return requirement.formats.map((kind) => KIND_LABELS[kind]).join(' / ');
    case 'pages':
      return text.format(copy.pages, { count: requirement.pages });
  }
}

/**
 * "Meets ≤ 50 KB · 200 × 230 px" when every part passed, otherwise "Doesn't meet" and only the
 * parts that failed; empty without parts.
 */
export function verdictLine(text: WorkspaceText, parts: readonly VerdictPart[]): string {
  if (parts.length === 0) return '';
  const failed = parts.filter((part) => !part.ok);
  const listed = (failed.length === 0 ? parts : failed)
    .map((part) => requirementText(text, part.requirement))
    .join(' · ');
  return text.format(
    failed.length === 0 ? text.messages.result.meets : text.messages.result.fails,
    {
      requirements: listed,
    },
  );
}
