/**
 * Target-size search (AGENTS.md §7). For one output size, a binary search over the encoder's
 * levels (JPEG qualities, PNG colour counts) finds the highest level whose file fits under the
 * maximum. When even the lowest level is too large and the dimensions may change, the size
 * shrinks by 0.9 and the search repeats. While the size can still shrink, the lowest level is a
 * floor rather than the encoder's minimum (ADR-0070): fewer pixels at a decent JPEG quality look
 * better than many pixels at a quality that shifts colours. When the best file is under the
 * minimum, the size grows (when allowed and only while the top level is still too small), and as
 * a last resort the file is padded. The encoder is a parameter, so the search runs on canvas
 * encoders in browsers and on reference encoders in tests.
 */
import { TARGET_SEARCH } from '@formtools/shared/constants';
import type { AppError } from '@formtools/shared/errors';
import { mapResult, ok, type Result } from '@formtools/shared/result';
import type { ByteRange } from '@formtools/shared/units';
import { growStep, shrinkStep } from './geometry';
import type { Size } from './orientation';

export interface Attempt<L> {
  readonly bytes: Uint8Array;
  readonly size: Size;
  readonly level: L;
}

export interface TargetSearch<L> {
  /** Encoder settings from the smallest file to the largest, such as JPEG qualities. */
  readonly levels: readonly [L, ...L[]];
  readonly encode: (size: Size, level: L) => Promise<Result<Uint8Array, AppError>>;
  readonly range: ByteRange;
  /** Output size to start from. */
  readonly size: Size;
  /** The dimensions may shrink to get under the maximum. */
  readonly shrink: boolean;
  /** The dimensions may grow to reach the minimum. */
  readonly grow: boolean;
  /**
   * The lowest level used at a size that may still shrink, or null to use every level (PNG:
   * fewer colours lose nothing on signatures and scans). At the last size the search can reach,
   * every level is tried.
   */
  readonly shrinkFloor: L | null;
  /**
   * Adds between `atLeast` and `atMost` bytes without changing the picture, or returns null;
   * null when the format has no such room (only JPEG has: comment segments).
   */
  readonly pad: ((bytes: Uint8Array, atLeast: number, atMost: number) => Uint8Array | null) | null;
}

export type TargetOutcome<L> =
  | (Attempt<L> & {
      readonly kind: 'found';
      /** Bytes added by padding; 0 when none were needed or possible. */
      readonly padding: number;
      readonly encodes: number;
    })
  | {
      readonly kind: 'too-large';
      /** The smallest file the search produced; still over the maximum. */
      readonly smallest: Attempt<L>;
      readonly encodes: number;
    };

/** JPEG and WebP qualities from 0.05 to 0.95 in steps of 0.01, the precision encoders use. */
export const QUALITY_LEVELS: readonly [number, ...number[]] = [
  TARGET_SEARCH.minQuality,
  ...Array.from(
    { length: Math.round((TARGET_SEARCH.maxQuality - TARGET_SEARCH.minQuality) * 100) },
    (_, index) => Math.round(TARGET_SEARCH.minQuality * 100 + index + 1) / 100,
  ),
];

interface LevelFit<L> {
  readonly status: 'fits' | 'too-large' | 'too-small';
  /** The highest level under the maximum; the lowest level when none is. */
  readonly best: Attempt<L>;
  readonly atTop: boolean;
  readonly encodes: number;
}

/**
 * The highest level from `from` up whose file is at most the maximum, at one size. The lowest
 * of them is tried first: when the size is far too large that one encode settles it. File size
 * grows with the level almost everywhere; where an encoder breaks that, the search still returns
 * a file that fits, just not always the very highest level.
 */
async function fitLevels<L>(
  search: TargetSearch<L>,
  size: Size,
  from: number,
): Promise<Result<LevelFit<L>, AppError>> {
  const { levels, range } = search;
  const top = levels.length - 1;
  let encodes = 0;
  const attempt = async (
    index: number,
  ): Promise<Result<Attempt<L> & { index: number }, AppError>> => {
    const level = levels[index] ?? levels[0];
    encodes += 1;
    return mapResult(await search.encode(size, level), (bytes) => ({ bytes, size, level, index }));
  };
  const verdict = (best: Attempt<L> & { index: number }): LevelFit<L> => ({
    status: best.bytes.length >= range.minBytes ? 'fits' : 'too-small',
    best,
    atTop: best.index === top,
    encodes,
  });

  const low = await attempt(from);
  if (!low.ok) return low;
  if (low.value.bytes.length > range.maxBytes) {
    return ok({ status: 'too-large', best: low.value, atTop: top === from, encodes });
  }
  if (top === from) return ok(verdict(low.value));
  const high = await attempt(top);
  if (!high.ok) return high;
  if (high.value.bytes.length <= range.maxBytes) return ok(verdict(high.value));

  let best = low.value;
  let above = top;
  while (above - best.index > 1 && encodes < TARGET_SEARCH.maxQualityIterations) {
    const probe = await attempt(Math.floor((best.index + above) / 2));
    if (!probe.ok) return probe;
    if (probe.value.bytes.length <= range.maxBytes) best = probe.value;
    else above = probe.value.index;
  }
  return ok(verdict(best));
}

export async function searchTarget<L>(
  search: TargetSearch<L>,
): Promise<Result<TargetOutcome<L>, AppError>> {
  let size = search.size;
  let encodes = 0;
  let smallest: Attempt<L> | null = null;
  let underMinimum: Attempt<L> | null = null;
  let direction: 'none' | 'shrinking' | 'growing' = 'none';
  // A floor that is not one of the levels is ignored; `QUALITY_LEVELS` holds the JPEG one.
  const floor =
    search.shrinkFloor === null ? 0 : Math.max(0, search.levels.indexOf(search.shrinkFloor));
  for (let steps = 0; ; steps += 1) {
    const mayResize = steps < TARGET_SEARCH.maxScaleSteps;
    const smaller = search.shrink && mayResize ? shrinkStep(size) : null;
    // Levels under the floor only at the last size the search can reach.
    const fit = await fitLevels(search, size, smaller === null ? 0 : floor);
    if (!fit.ok) return fit;
    encodes += fit.value.encodes;
    const { status, best } = fit.value;
    if (status === 'fits') return ok({ kind: 'found', ...best, padding: 0, encodes });

    if (status === 'too-large') {
      smallest = smallest === null || best.bytes.length < smallest.bytes.length ? best : smallest;
      // Growing jumped from under the minimum to over the maximum: pad the last file instead.
      if (underMinimum !== null) return ok(padded(underMinimum, search, encodes));
      if (smaller === null) return ok({ kind: 'too-large', smallest, encodes });
      direction = 'shrinking';
      size = smaller;
      continue;
    }

    underMinimum = best;
    // A larger picture helps only when even the top level is too small, and never after
    // shrinking, which already showed that the larger size is too large.
    const canGrow = search.grow && fit.value.atTop && direction !== 'shrinking' && mayResize;
    const next = canGrow ? growStep(size) : null;
    if (next === null) return ok(padded(best, search, encodes));
    direction = 'growing';
    size = next;
  }
}

/** The attempt padded up to the minimum when the format allows it, else as it is. */
function padded<L>(
  attempt: Attempt<L>,
  search: TargetSearch<L>,
  encodes: number,
): TargetOutcome<L> {
  const missing = search.range.minBytes - attempt.bytes.length;
  const bytes =
    missing > 0 && search.pad !== null
      ? search.pad(attempt.bytes, missing, search.range.maxBytes - attempt.bytes.length)
      : null;
  return bytes === null
    ? { kind: 'found', ...attempt, padding: 0, encodes }
    : { kind: 'found', ...attempt, bytes, padding: bytes.length - attempt.bytes.length, encodes };
}
