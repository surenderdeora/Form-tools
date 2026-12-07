import { describe, expect, it } from 'vitest';
import { defaultPublicSettings, type PublicSettings } from '@formtools/shared/schemas/settings';
import { indexablePages, sitemapEntries } from './site-pages';

const SITE = 'https://forms.example';
const NO_PASSPORT = { hasPublishedPassportPresets: false };
const WITH_PASSPORT = { hasPublishedPassportPresets: true };

function withEffectiveDate(effectiveDate: string | null): PublicSettings {
  const base = defaultPublicSettings();
  return { ...base, legal: { ...base.legal, effectiveDate } };
}

describe('indexable pages', () => {
  it('are the home page, the visible hubs and the trust pages', () => {
    const paths = indexablePages(defaultPublicSettings(), NO_PASSPORT).map((page) => page.path);
    expect(paths).toEqual([
      '/',
      '/image-tools',
      '/pdf-tools',
      '/calculators',
      '/exams',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/disclaimer',
      '/cookies',
    ]);
    // The passport hub exists only once a passport or visa preset is published.
    expect(
      indexablePages(defaultPublicSettings(), WITH_PASSPORT).map((page) => page.path),
    ).toContain('/passport-visa-photo');
  });

  it('carry the effective date from Settings on the dated policies only', () => {
    const dated = indexablePages(withEffectiveDate('2026-12-01'), NO_PASSPORT);
    expect(Object.fromEntries(dated.map((page) => [page.path, page.lastModified]))).toEqual({
      '/': null,
      '/image-tools': null,
      '/pdf-tools': null,
      '/calculators': null,
      '/exams': null,
      '/about': null,
      '/contact': null,
      '/privacy': '2026-12-01',
      '/terms': '2026-12-01',
      '/disclaimer': '2026-12-01',
      '/cookies': '2026-12-01',
    });
    const undated = indexablePages(withEffectiveDate(null), NO_PASSPORT);
    expect(undated.every((page) => page.lastModified === null)).toBe(true);
  });
});

describe('sitemap entries', () => {
  it('list every page in every locale with all language versions', () => {
    const entries = sitemapEntries(
      SITE,
      indexablePages(withEffectiveDate('2026-12-01'), NO_PASSPORT),
    );
    expect(entries).toHaveLength(22);
    expect(entries.slice(0, 2)).toEqual([
      {
        url: 'https://forms.example/',
        alternates: {
          languages: {
            en: 'https://forms.example/',
            hi: 'https://forms.example/hi',
            'x-default': 'https://forms.example/',
          },
        },
      },
      {
        url: 'https://forms.example/hi',
        alternates: {
          languages: {
            en: 'https://forms.example/',
            hi: 'https://forms.example/hi',
            'x-default': 'https://forms.example/',
          },
        },
      },
    ]);
    expect(entries.find((entry) => entry.url === 'https://forms.example/hi/privacy')).toEqual({
      url: 'https://forms.example/hi/privacy',
      lastModified: '2026-12-01',
      alternates: {
        languages: {
          en: 'https://forms.example/privacy',
          hi: 'https://forms.example/hi/privacy',
          'x-default': 'https://forms.example/privacy',
        },
      },
    });
    expect(new Set(entries.map((entry) => entry.url)).size).toBe(entries.length);
  });
});
