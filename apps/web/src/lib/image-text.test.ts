import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  CARD_DESCRIPTION_MAX,
  cardText,
  DRAWABLE_RANGES,
  imageMonogram,
  isDrawable,
} from './image-text';

/** Code points the font maps to a glyph, read from its Windows Unicode (3, 1) format 4 cmap. */
function mappedCodePoints(font: Buffer): Set<number> {
  const mapped = new Set<number>();
  let cmap = -1;
  for (let table = 0; table < font.readUInt16BE(4); table += 1) {
    const record = 12 + 16 * table;
    if (font.toString('latin1', record, record + 4) === 'cmap') {
      cmap = font.readUInt32BE(record + 8);
    }
  }
  if (cmap < 0) return mapped;
  for (let index = 0; index < font.readUInt16BE(cmap + 2); index += 1) {
    const record = cmap + 4 + 8 * index;
    const subtable = cmap + font.readUInt32BE(record + 4);
    const isUnicodeBmp = font.readUInt16BE(record) === 3 && font.readUInt16BE(record + 2) === 1;
    if (!isUnicodeBmp || font.readUInt16BE(subtable) !== 4) continue;
    const segments = font.readUInt16BE(subtable + 6) / 2;
    const ends = subtable + 14;
    const starts = ends + 2 * segments + 2;
    const deltas = starts + 2 * segments;
    const rangeOffsets = deltas + 2 * segments;
    for (let segment = 0; segment < segments; segment += 1) {
      const start = font.readUInt16BE(starts + 2 * segment);
      const end = font.readUInt16BE(ends + 2 * segment);
      const delta = font.readUInt16BE(deltas + 2 * segment);
      const rangeOffsetAt = rangeOffsets + 2 * segment;
      const rangeOffset = font.readUInt16BE(rangeOffsetAt);
      for (let code = start; code <= end && code !== 0xffff; code += 1) {
        const raw =
          rangeOffset === 0
            ? code
            : font.readUInt16BE(rangeOffsetAt + rangeOffset + 2 * (code - start));
        const glyph = rangeOffset !== 0 && raw === 0 ? 0 : (raw + delta) & 0xffff;
        if (glyph !== 0) mapped.add(code);
      }
    }
  }
  return mapped;
}

describe('drawable text', () => {
  it('matches the font that next/og bundles', () => {
    const fontPath = createRequire(import.meta.url).resolve(
      'next/dist/compiled/@vercel/og/Geist-Regular.ttf',
    );
    const mapped = mappedCodePoints(readFileSync(fontPath));
    expect(mapped.size).toBeGreaterThan(500);
    const missing: string[] = [];
    for (const [from, to] of DRAWABLE_RANGES) {
      for (let code = from; code <= to; code += 1) {
        if (!mapped.has(code)) missing.push(`U+${code.toString(16).toUpperCase()}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('accepts Latin text and refuses scripts and emoji the font cannot draw', () => {
    expect(isDrawable('Site Name')).toBe(true);
    expect(isDrawable('Café Forms – ₹0, “free”…')).toBe(true);
    expect(isDrawable('फॉर्म टूल्स')).toBe(false);
    expect(isDrawable('Forms 👍')).toBe(false);
    expect(isDrawable('Łódź')).toBe(false);
    expect(isDrawable('soft­hyphen')).toBe(false);
  });
});

describe('image monogram', () => {
  it('uses the site name, else the first label of the hostname', () => {
    expect(imageMonogram('Site Name', 'https://forms.example')).toBe('SN');
    expect(imageMonogram('फॉर्म टूल्स', 'https://photo-size.example')).toBe('PS');
    expect(imageMonogram('फॉर्म', 'http://localhost:3000')).toBe('L');
  });
});

describe('share card text', () => {
  const base = {
    siteName: 'Site Name',
    tagline: '',
    fallbackDescription: 'Free tools for online forms.',
    siteUrl: 'https://forms.example',
  };

  it('shows the tagline, or the description when the tagline is empty or not drawable', () => {
    expect(cardText({ ...base, tagline: 'Photos that portals accept' })).toEqual({
      monogram: 'SN',
      name: 'Site Name',
      nameSize: 88,
      description: 'Photos that portals accept',
      host: 'forms.example',
    });
    expect(cardText(base).description).toBe('Free tools for online forms.');
    expect(cardText({ ...base, tagline: 'फ़ॉर्म के लिए फ़ोटो' }).description).toBe(
      'Free tools for online forms.',
    );
  });

  it('falls back to the hostname for a name the font cannot draw', () => {
    const text = cardText({ ...base, siteName: 'फॉर्म टूल्स', siteUrl: 'http://localhost:3000' });
    expect(text.name).toBe('localhost:3000');
    expect(text.monogram).toBe('L');
  });

  it('sizes long names to two lines and shortens long descriptions', () => {
    expect(cardText({ ...base, siteName: 'Twenty Four Characters!!' }).nameSize).toBe(72);
    expect(cardText({ ...base, siteName: 'x'.repeat(40) }).nameSize).toBe(60);
    const long = cardText({ ...base, tagline: 'word '.repeat(40) }).description;
    expect(Array.from(long).length).toBeLessThanOrEqual(CARD_DESCRIPTION_MAX);
    expect(long.endsWith('…')).toBe(true);
  });
});
