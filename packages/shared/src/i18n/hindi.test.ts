import { describe, expect, it } from 'vitest';
import { flattenCatalog } from './catalog';
import { readCatalog } from './files';

/**
 * What Hindi messages keep in Latin letters (docs/CONTENT_GUIDE.md): abbreviations, file formats
 * and units, and the names of products, keys, paper sizes and services.
 */
const LATIN_IN_HINDI = new Set([
  'KB',
  'MB',
  'PDF',
  'JPG',
  'JPEG',
  'PNG',
  'WebP',
  'HEIC',
  'AVIF',
  'GIF',
  'BMP',
  'SVG',
  'DPI',
  'ZIP',
  'CGPA',
  'cm',
  'mm',
  'px',
  'ID',
  'iPhone',
  'Android',
  'Chrome',
  'Firefox',
  'Safari',
  'Edge',
  'JavaScript',
  'Letter',
  'Ctrl',
  'Cmd',
  'Enter',
  'Esc',
  'Facebook',
  'Instagram',
  'YouTube',
  'LinkedIn',
  'Telegram',
  'WhatsApp',
]);

/**
 * The Latin words of a message that people read as Hindi text. Left out: what is quoted (names
 * people see on other screens, examples of what they type), rich-text tags, e-mail examples and
 * the ICU syntax (argument names, types and plural or select cases).
 */
function latinWords(message: string): string[] {
  const text = message
    .replace(/“[^”]*”/gu, ' ')
    .replace(/<\/?[a-z]+>/giu, ' ')
    .replace(/\S+@\S+/gu, ' ')
    .replace(/\{\s*\w+\s*(?:,\s*\w+\s*,?)?/gu, ' ')
    .replace(/(?:\b\w+|=\d+)\s*\{/gu, ' ');
  return text.match(/[A-Za-z]{2,}/gu) ?? [];
}

/** Words the site spells with their nukta, as they are found without it. */
const WITHOUT_NUKTA = /गलत|खराब|खत्म|खाली|खुद|दिक्कत|तारीख(?!़)/u;

describe('the Hindi catalog (docs/CONTENT_GUIDE.md)', () => {
  it('finds Latin words in Hindi text, but not in quotes, tags or ICU syntax', () => {
    expect(latinWords('इस photo में signature नहीं मिला।')).toEqual(['photo', 'signature']);
    expect(latinWords('{count, plural, one {# टूल} other {# टूल}}')).toEqual([]);
    expect(latinWords('{kind, select, photo {फ़ोटो} other {फ़ाइल}}')).toEqual([]);
    expect(latinWords('जैसे “photo 50 kb” लिखें, या <link>यहाँ</link> देखें।')).toEqual([]);
    expect(latinWords('जैसे name@example.com।')).toEqual([]);
  });

  it('writes words in Devanagari, keeping only abbreviations, formats and names in Latin letters', () => {
    const { messages } = flattenCatalog(readCatalog('hi'));
    const stray = [...messages].flatMap(([key, message]) =>
      latinWords(message)
        .filter((word) => !LATIN_IN_HINDI.has(word))
        .map((word) => `${key}: ${word}`),
    );
    expect(stray).toEqual([]);
  });

  it('spells words with their nukta', () => {
    const { messages } = flattenCatalog(readCatalog('hi'));
    for (const [key, message] of messages) {
      expect(WITHOUT_NUKTA.test(message), `${key}: ${message}`).toBe(false);
    }
  });
});
