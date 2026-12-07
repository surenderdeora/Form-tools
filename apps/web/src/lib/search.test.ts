import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  normalizeSearchText,
  popularEntries,
  searchEntries,
  tokenize,
  type SearchEntry,
} from './search';

function entry(id: string, partial: Partial<SearchEntry> = {}): SearchEntry {
  return {
    id,
    kind: 'tool',
    title: id,
    description: '',
    href: `/${id}`,
    icon: 'scale',
    terms: [],
    popularity: 1,
    ...partial,
  };
}

const ENTRIES: readonly SearchEntry[] = [
  entry('resize-image-to-kb', {
    title: 'Resize Image to KB',
    description: 'Make a photo exactly the size a form asks for.',
    terms: ['resize image to kb', 'photo ka size kam karna', 'photo kb kam kaise kare'],
    popularity: 1,
  }),
  entry('compress-pdf', {
    title: 'Compress PDF',
    description: 'Make a PDF smaller.',
    terms: ['compress pdf', 'pdf size kam kare'],
    popularity: 2,
  }),
  entry('resize-image-to-20kb', {
    kind: 'preset',
    title: 'Resize image to 20 KB',
    terms: ['resize image to 20kb', 'photo 20kb'],
    popularity: 101,
  }),
  entry('resize-image-to-200kb', {
    kind: 'preset',
    title: 'Resize image to 200 KB',
    terms: ['resize image to 200kb', 'photo 200kb'],
    popularity: 104,
  }),
  entry('compress-pdf-to-200kb', {
    kind: 'preset',
    title: 'Compress PDF to 200 KB',
    terms: ['compress pdf to 200kb', 'pdf 200kb kaise kare'],
    popularity: 102,
  }),
  entry('age-calculator', {
    title: 'उम्र कैलकुलेटर',
    description: 'किसी भी तारीख़ पर अपनी सटीक उम्र जानें।',
    terms: ['age calculator', 'umar kitni hai'],
    popularity: 3,
  }),
];

const ids = (results: readonly SearchEntry[]) => results.map((result) => result.id);

describe('normalizeSearchText', () => {
  it('splits numbers from units and drops punctuation', () => {
    expect(normalizeSearchText('Photo 20KB!')).toBe('photo 20 kb');
    expect(normalizeSearchText('200x230-pixels')).toBe('200 x 230 pixels');
    expect(normalizeSearchText('  PDF,   1MB ')).toBe('pdf 1 mb');
  });

  it('evens out Devanagari nukta and chandrabindu variants', () => {
    expect(normalizeSearchText('फ़ोटो')).toBe(normalizeSearchText('फोटो'));
    expect(normalizeSearchText('हाँ')).toBe(normalizeSearchText('हां'));
  });

  it('never produces empty tokens', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(tokenize(text).every((token) => token.length > 0)).toBe(true);
      }),
    );
  });
});

describe('searchEntries', () => {
  it('finds tools from Hinglish phrases', () => {
    expect(ids(searchEntries(ENTRIES, 'photo ka size kam karna'))[0]).toBe('resize-image-to-kb');
    expect(ids(searchEntries(ENTRIES, 'pdf ka size kam kaise kare'))[0]).toBe('compress-pdf');
  });

  it('ranks the exact size preset first and never confuses 20 with 200', () => {
    const results = ids(searchEntries(ENTRIES, 'photo 20kb'));
    expect(results[0]).toBe('resize-image-to-20kb');
    expect(ids(searchEntries(ENTRIES, 'pdf 200 kb'))[0]).toBe('compress-pdf-to-200kb');
    expect(ids(searchEntries(ENTRIES, '20'))).toEqual(['resize-image-to-20kb']);
  });

  it('matches word prefixes while typing', () => {
    expect(ids(searchEntries(ENTRIES, 'comp'))).toContain('compress-pdf');
  });

  it('matches localized Devanagari titles regardless of spelling variants', () => {
    expect(ids(searchEntries(ENTRIES, 'उम्र'))).toEqual(['age-calculator']);
    expect(ids(searchEntries(ENTRIES, 'तारीख'))).toEqual(['age-calculator']);
  });

  it('returns nothing for empty or unrelated queries and respects the limit', () => {
    expect(searchEntries(ENTRIES, '   ')).toEqual([]);
    expect(searchEntries(ENTRIES, 'spreadsheet macro')).toEqual([]);
    expect(searchEntries(ENTRIES, 'resize', 1)).toHaveLength(1);
  });

  it('falls back to stop words when the query has nothing else', () => {
    expect(searchEntries(ENTRIES, 'how to')).toEqual([]);
  });

  it('only ever returns entries from the index, at most `limit`', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), fc.integer({ min: 1, max: 10 }), (query, limit) => {
        const results = searchEntries(ENTRIES, query, limit);
        expect(results.length).toBeLessThanOrEqual(limit);
        for (const result of results) expect(ENTRIES).toContain(result);
      }),
    );
  });
});

describe('popularEntries', () => {
  it('orders by popularity', () => {
    expect(ids(popularEntries(ENTRIES, 3))).toEqual([
      'resize-image-to-kb',
      'compress-pdf',
      'age-calculator',
    ]);
  });
});
