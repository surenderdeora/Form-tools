import { FONT_FILES, type FontFile } from '@formtools/shared/fonts';
import { describe, expect, it } from 'vitest';
import { createCanvas } from '../image/canvas';
import { FIXTURES, fixtureUrl } from '../test-support/fixtures';
import { fontSource, SITE_FONTS } from '../test-support/fonts';
import { canLoadFonts, fontFaceSet, loadFonts, TEXT_FONT_FAMILY, type FontSource } from './fonts';

const FONT = `600 40px "${TEXT_FONT_FAMILY}", sans-serif`;

/** Width of `text` drawn in `font` on a canvas. */
function widthOf(text: string, font: string): number {
  const pair = createCanvas({ width: 8, height: 8 });
  if (!pair.ok) throw new Error(pair.error.code);
  pair.value.context.font = font;
  return pair.value.context.measureText(text).width;
}

/** Registers one file alone under its own family, so its widths can be compared. */
async function probe(family: string, font: FontFile): Promise<FontFace> {
  const response = await fetch(fontSource(font).url);
  const face = new FontFace(family, await response.arrayBuffer(), { weight: font.weight });
  await face.load();
  document.fonts.add(face);
  return face;
}

describe('fonts for canvas text', () => {
  it('loads the site fonts on this thread before anything is drawn', async () => {
    expect(canLoadFonts()).toBe(true);
    expect(fontFaceSet()).toBe(document.fonts);
    const text = 'Rahul Kumar राहुल कुमार 07/03/2026';
    expect(await loadFonts(SITE_FONTS, FONT, text)).toEqual({ ok: true, value: true });
    expect(document.fonts.check(FONT, text)).toBe(true);
    // Loaded once: a second call reuses the faces.
    const count = document.fonts.size;
    expect(await loadFonts(SITE_FONTS, FONT, text)).toEqual({ ok: true, value: true });
    expect(document.fonts.size).toBe(count);
  });

  it('draws Latin with Inter and Devanagari with Noto Sans Devanagari', async () => {
    expect(await loadFonts(SITE_FONTS, FONT, 'Rahul राहुल')).toMatchObject({ ok: true });
    const faces = [
      await probe('Probe Latin', FONT_FILES.latin),
      await probe('Probe Devanagari', FONT_FILES.devanagari),
    ];
    try {
      expect(widthOf('Rahul', FONT)).toBeCloseTo(widthOf('Rahul', '600 40px "Probe Latin"'), 3);
      expect(widthOf('राहुल', FONT)).toBeCloseTo(widthOf('राहुल', '600 40px "Probe Devanagari"'), 3);
    } finally {
      for (const face of faces) document.fonts.delete(face);
    }
  });

  it('fails cleanly when a file is missing or is not a font, or the font string is invalid', async () => {
    const [latin] = SITE_FONTS;
    if (latin === undefined) throw new Error('no font');
    const broken: FontSource[] = [
      { ...latin, url: fixtureUrl('missing.woff2').href },
      { ...latin, url: fixtureUrl(FIXTURES.photo).href },
    ];
    for (const source of broken) {
      expect(await loadFonts([source], FONT, 'A')).toMatchObject({
        ok: false,
        error: { code: 'FONT_LOAD_FAILED' },
      });
    }
    expect(await loadFonts(SITE_FONTS, 'not a font', 'A')).toMatchObject({
      ok: false,
      error: { code: 'FONT_LOAD_FAILED' },
    });
  });
});
