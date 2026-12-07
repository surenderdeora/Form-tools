import { describe, expect, it } from 'vitest';
import {
  darkBounds,
  darkRowRuns,
  decodeOrThrow,
  fetchFixture,
  pixelAt,
  type Box,
} from '../test-support/browser';
import { FIXTURES, fixtureUrl, PHOTO_SIZE } from '../test-support/fixtures';
import { SITE_FONTS } from '../test-support/fonts';
import type { CanvasPair } from './canvas';
import { processNameDate, type NameDateJob } from './name-date';
import type { ImageResult } from './pipeline';

const JOB: NameDateJob = {
  crop: null,
  width: 200,
  height: 230,
  stripRatio: 0.18,
  name: 'RAHUL KUMAR',
  date: '2026-03-07',
  dateFormat: 'DD/MM/YYYY',
  format: 'png',
  range: null,
  quality: 0.9,
  lockDimensions: true,
  allowUpscale: false,
  dpi: null,
};

/** 200 × 230 with an 18 % strip: the photo is 189 px high, the text box 180 × 31 at (10, 194). */
const PHOTO_HEIGHT = 189;
const TEXT_BOX: Box = { left: 10, top: 194, right: 189, bottom: 224 };
const STRIP: Box = { left: 0, top: PHOTO_HEIGHT, right: 199, bottom: 229 };

async function stamp(job: Partial<NameDateJob>, fixture: string = FIXTURES.photo) {
  return processNameDate(
    await decodeOrThrow(await fetchFixture(fixture)),
    { ...JOB, ...job },
    SITE_FONTS,
  );
}

async function stamped(job: Partial<NameDateJob>, fixture?: string): Promise<ImageResult> {
  const result = await stamp(job, fixture);
  if (!result.ok) throw new Error(`name and date failed: ${result.error.code}`);
  return result.value;
}

async function picture(result: ImageResult): Promise<CanvasPair> {
  return (await decodeOrThrow(result.bytes)).image;
}

function isWhite(pair: CanvasPair, x: number, y: number): boolean {
  return pixelAt(pair, x, y)
    .slice(0, 3)
    .every((channel) => channel >= 245);
}

describe('the name and date strip', () => {
  it('prints the name and date in a white strip under the photo, inside the size limit', async () => {
    const result = await stamped({ format: 'jpeg', range: { minBytes: 0, maxBytes: 50_000 } });
    expect(result).toMatchObject({ format: 'jpeg', size: { width: 200, height: 230 } });
    expect(result.verdict.ok).toBe(true);
    expect(result.bytes.length).toBeLessThanOrEqual(50_000);
    const back = await picture(result);
    // The photo fills the top (its face is in the middle) and the strip is paper.
    expect(isWhite(back, 100, 95)).toBe(false);
    expect(isWhite(back, 0, 0)).toBe(false);
    for (const [x, y] of [
      [2, 192],
      [197, 192],
      [2, 227],
      [197, 227],
    ] as const) {
      expect(isWhite(back, x, y)).toBe(true);
    }
    // The text stays inside its box, centred, and as large as the box allows.
    const text = darkBounds(back, STRIP);
    if (text === null) throw new Error('no text in the strip');
    expect(text.left).toBeGreaterThanOrEqual(TEXT_BOX.left - 1);
    expect(text.right).toBeLessThanOrEqual(TEXT_BOX.right + 1);
    expect(text.top).toBeGreaterThanOrEqual(TEXT_BOX.top - 1);
    expect(text.bottom).toBeLessThanOrEqual(TEXT_BOX.bottom + 1);
    expect(Math.abs(text.left - (199 - text.right))).toBeLessThanOrEqual(2);
    expect(text.bottom - text.top + 1).toBeGreaterThanOrEqual(24);
  });

  it('sets the name and the date on two lines, and only the date when there is no name', async () => {
    const both = await picture(await stamped({}));
    expect(darkRowRuns(both, STRIP)).toHaveLength(2);
    const dateOnly = await picture(await stamped({ name: '' }));
    expect(darkRowRuns(dateOnly, STRIP)).toHaveLength(1);
  });

  it('breaks a long name over two lines when that gives larger text', async () => {
    const result = await picture(await stamped({ name: 'ANANYA KRISHNAMURTHY SUBRAMANIAN' }));
    expect(darkRowRuns(result, STRIP)).toHaveLength(3);
  });

  it('prints a Hindi name in Devanagari', async () => {
    const result = await stamped({ name: 'राहुल कुमार', dateFormat: 'DD.MM.YYYY' });
    expect(result.verdict.ok).toBe(true);
    const back = await picture(result);
    const runs = darkRowRuns(back, STRIP);
    expect(runs).toHaveLength(2);
    const text = darkBounds(back, STRIP);
    if (text === null) throw new Error('no text in the strip');
    expect(text.right - text.left).toBeGreaterThan(40);
  });

  it('adds the strip below the photo when no size is given', async () => {
    const result = await stamped({ width: null, height: null, lockDimensions: false });
    // 900 px of photo is 82 % of the output.
    expect(result.size).toEqual({ width: PHOTO_SIZE.width, height: Math.round(900 / 0.82) });
  });

  it('enlarges a small photo only when allowed, and says so', async () => {
    expect(await stamp({}, FIXTURES.orientation(1))).toMatchObject({
      ok: false,
      error: { code: 'IMAGE_TOO_SMALL' },
    });
    const result = await stamped({ allowUpscale: true }, FIXTURES.orientation(1));
    expect(result.notices).toContain('upscaled');
  });

  it('refuses text that cannot be read at the smallest size', async () => {
    expect(
      await stamp({ width: 100, height: 100, stripRatio: 0.1, name: 'A'.repeat(60) }),
    ).toMatchObject({ ok: false, error: { code: 'TEXT_TOO_LONG' } });
  });

  it('refuses invalid settings and reports fonts that cannot load', async () => {
    const cases: [Partial<NameDateJob>, string][] = [
      [{ date: '2026-02-30' }, 'DATE_INVALID'],
      [{ name: ' ', date: null }, 'INPUT_INVALID'],
      [{ stripRatio: 0.05 }, 'INPUT_INVALID'],
      [{ height: 1 }, 'INPUT_INVALID'],
      // 10 000 px wide makes the photo 7500 px high; with a 40 % strip the output would be taller
      // than any output may be.
      [{ width: 10_000, height: null, stripRatio: 0.4, allowUpscale: true }, 'INPUT_INVALID'],
    ];
    for (const [job, code] of cases) {
      expect(await stamp(job)).toMatchObject({ ok: false, error: { code } });
    }
    const [latin] = SITE_FONTS;
    if (latin === undefined) throw new Error('no font');
    const decoded = await decodeOrThrow(await fetchFixture(FIXTURES.photo));
    const missing = { ...latin, url: fixtureUrl('missing.woff2').href };
    expect(await processNameDate(decoded, JOB, [missing])).toMatchObject({
      ok: false,
      error: { code: 'FONT_LOAD_FAILED' },
    });
  });
});
