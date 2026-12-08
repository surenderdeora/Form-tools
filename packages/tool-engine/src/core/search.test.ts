import { err, ok } from '@formtools/shared/result';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_BUILDS, RASTER_LEVELS } from '../pdf/raster';
import { highestFit, type Found } from './search';

interface Level {
  readonly level: number;
}

/** Most builds the search may make above level 0. */
function buildLimit(top: number): number {
  return top === 0 ? 0 : 1 + Math.ceil(Math.log2(top));
}

/** Searches levels where `fits[index]` says whether a level fits (level 0 always does). */
async function search(fits: readonly boolean[]): Promise<{ found: Found<Level>; built: number[] }> {
  const built: number[] = [];
  const result = await highestFit<Level, never>({ level: 0 }, fits.length - 1, (index) => {
    built.push(index);
    return Promise.resolve(ok(fits[index] === true ? { level: index } : null));
  });
  if (!result.ok) throw new Error('the search failed');
  return { found: result.value, built };
}

/** Levels 0 to `top`, of which those up to `last` fit, as when size grows with the level. */
const growing = fc
  .integer({ min: 0, max: 64 })
  .chain((top) =>
    fc
      .integer({ min: 0, max: top })
      .map((last) => Array.from({ length: top + 1 }, (_, index) => index <= last)),
  );

describe('the level search', () => {
  it('finds the highest level that fits, building each level at most once (property)', async () => {
    await fc.assert(
      fc.asyncProperty(growing, async (fits) => {
        const top = fits.length - 1;
        const last = fits.lastIndexOf(true);
        const { found, built } = await search(fits);
        expect(found).toEqual({ index: last, value: { level: last } });
        expect(built.length).toBeLessThanOrEqual(buildLimit(top));
        expect(new Set(built).size).toBe(built.length);
        expect(built.every((index) => index >= 1 && index <= top)).toBe(true);
      }),
    );
  });

  it('returns a level that fits, whose next level was built and did not, whatever the sizes (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { maxLength: 64 }), async (above) => {
        const fits = [true, ...above];
        const top = fits.length - 1;
        const { found, built } = await search(fits);
        const next = found.index + 1;
        expect(fits[found.index]).toBe(true);
        expect(found.value).toEqual({ level: found.index });
        expect(found.index === 0 || built.includes(found.index)).toBe(true);
        expect(next > top || (built.includes(next) && fits[next] === false)).toBe(true);
        expect(built.length).toBeLessThanOrEqual(buildLimit(top));
      }),
    );
  });

  it('stops at the first build that fails, and returns its error (property)', async () => {
    await fc.assert(
      fc.asyncProperty(growing, fc.nat({ max: 7 }), async (fits, failing) => {
        const built: number[] = [];
        const result = await highestFit({ level: 0 }, fits.length - 1, (index) => {
          built.push(index);
          if (built.length - 1 === failing) return Promise.resolve(err('CANVAS_LIMIT'));
          return Promise.resolve(ok(fits[index] === true ? { level: index } : null));
        });
        const expected = result.ok ? built.length <= failing : built.length === failing + 1;
        expect(expected).toBe(true);
        expect(result.ok || result.error === 'CANVAS_LIMIT').toBe(true);
      }),
    );
  });

  it('keeps the PDF size search within MAX_BUILDS files, the smallest level included', () => {
    expect(MAX_BUILDS).toBe(1 + buildLimit(RASTER_LEVELS.length - 1));
  });
});
