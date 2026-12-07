/**
 * Monogram shown instead of a logo until the owner uploads one (AGENTS.md §1): the first
 * user-perceived character of the first two words, so Devanagari names keep their vowel signs.
 */

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function firstGrapheme(word: string): string {
  for (const { segment } of segmenter.segment(word)) return segment;
  return '';
}

export function monogramOf(siteName: string): string {
  const words = siteName
    .trim()
    .split(/[\s\-_.]+/u)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const letters = words
    .slice(0, 2)
    .map((word) => firstGrapheme(word.replace(/^[^\p{L}\p{N}]+/u, '')));
  const text = letters.join('').toLocaleUpperCase();
  return text === '' ? '?' : text;
}
