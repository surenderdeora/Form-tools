/**
 * The level search behind the PDF size limits (ADR-0060), apart from building files so that it
 * can be tested on its own. Levels are numbered from 0, the smallest file, up to the largest.
 */
import { ok, type Result } from '@formtools/shared/result';

export interface Found<T> {
  readonly index: number;
  readonly value: T;
}

/**
 * The highest level up to `top` whose file fits, when level 0 is known to fit with `lowest`.
 * `fitsAt` builds a level and gives its file, or null when it does not fit. The top level is
 * built first, then a binary search runs between the highest level that fits and the lowest that
 * does not: at most 1 + ⌈log₂ top⌉ builds. Sizes grow with the level almost everywhere; where
 * they do not, the result still fits, and the level above it was built and did not.
 */
export async function highestFit<T extends object, E>(
  lowest: T,
  top: number,
  fitsAt: (index: number) => Promise<Result<T | null, E>>,
): Promise<Result<Found<T>, E>> {
  let best: Found<T> = { index: 0, value: lowest };
  if (top <= 0) return ok(best);
  const highest = await fitsAt(top);
  if (!highest.ok) return highest;
  if (highest.value !== null) return ok({ index: top, value: highest.value });
  let above = top;
  while (above - best.index > 1) {
    const middle = Math.floor((best.index + above) / 2);
    const probe = await fitsAt(middle);
    if (!probe.ok) return probe;
    if (probe.value === null) above = middle;
    else best = { index: middle, value: probe.value };
  }
  return ok(best);
}
