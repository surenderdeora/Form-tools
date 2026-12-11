import { describe, expect, it } from 'vitest';
import type { PresetSpec, PublicPreset } from '@formtools/shared/schemas/presets';
import { defaultPublicSettings, type PublicSettings } from '@formtools/shared/schemas/settings';
import {
  getTool,
  PRESET_PAGE_BY_SLUG,
  TOOL_PAGE_SLUGS,
  type VisibilityContext,
} from '@formtools/shared/tools';
import { GUIDE_SLUGS, type GuideSlug } from '@/content/guides';
import { indexablePages, sitemapEntries, type SiteContent } from './site-pages';

const SITE = 'https://forms.example';
const NO_PASSPORT: VisibilityContext = { hasPublishedPassportPresets: false };
const WITH_PASSPORT: VisibilityContext = { hasPublishedPassportPresets: true };
const GUIDE_REVIEWS: ReadonlyMap<GuideSlug, string> = new Map(
  GUIDE_SLUGS.map((slug) => [slug, '2026-12-11']),
);
const NOTHING_PUBLISHED: SiteContent = { presets: [], guideReviews: GUIDE_REVIEWS };

function withEffectiveDate(effectiveDate: string | null): PublicSettings {
  const base = defaultPublicSettings();
  return { ...base, legal: { ...base.legal, effectiveDate } };
}

/** Fictional presets: the tests are about the pages, never about real exams or passports. */
function preset(overrides: Partial<PublicPreset>): PublicPreset {
  const photo: PresetSpec = {
    kind: 'photo',
    formats: ['jpeg'],
    minKb: null,
    maxKb: 50,
    widthPx: null,
    heightPx: null,
    widthMm: null,
    heightMm: null,
    dpi: null,
    background: null,
    notes: null,
  };
  return {
    slug: 'example-exam',
    kind: 'exam',
    country: null,
    name: { en: 'Example Exam' },
    conductingBody: { en: 'Example Board' },
    specs: [photo],
    rejectionReasons: [],
    faqs: [],
    sourceUrl: 'https://example.org/notice',
    sourceTitle: 'Example notice',
    verifiedOn: '2026-12-01',
    updatedAt: '2026-12-03T09:30:00.000Z',
    ...overrides,
  };
}

function paths(settings: PublicSettings, visibility: VisibilityContext, content: SiteContent) {
  return indexablePages(settings, visibility, content).map((page) => page.path);
}

describe('indexable pages', () => {
  it('are the home page, hubs, tools, ready-made sizes, guides and trust pages', () => {
    const listed = paths(defaultPublicSettings(), NO_PASSPORT, NOTHING_PUBLISHED);
    expect(listed.slice(0, 5)).toEqual([
      '/',
      '/image-tools',
      '/pdf-tools',
      '/calculators',
      '/exams',
    ]);
    // Every tool and size preset page, in the registry's order, except the hidden passport tool.
    expect(listed.slice(5, 5 + TOOL_PAGE_SLUGS.length - 1)).toEqual(
      TOOL_PAGE_SLUGS.filter((slug) => slug !== 'passport-photo-maker').map((slug) => `/${slug}`),
    );
    expect(listed.slice(-12)).toEqual([
      '/guides',
      '/guides/why-form-uploads-get-rejected',
      '/guides/kb-pixels-and-dpi',
      '/guides/scan-signature-with-phone',
      '/guides/passport-size-photo-at-home',
      '/guides/reduce-pdf-size-for-upload',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/disclaimer',
      '/cookies',
    ]);
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed).toHaveLength(5 + TOOL_PAGE_SLUGS.length - 1 + 12);
  });

  it('list the passport tool and hub only once a passport or visa preset is published', () => {
    const hidden = paths(defaultPublicSettings(), NO_PASSPORT, NOTHING_PUBLISHED);
    expect(hidden).not.toContain('/passport-photo-maker');
    expect(hidden).not.toContain('/passport-visa-photo');
    const shown = paths(defaultPublicSettings(), WITH_PASSPORT, NOTHING_PUBLISHED);
    expect(shown).toContain('/passport-photo-maker');
    expect(shown).toContain('/passport-visa-photo');
  });

  it('list a preset page only when the settings and the presets both publish it', () => {
    const exam = preset({});
    const passport = preset({ slug: 'example-passport', kind: 'passport', country: 'ZZ' });
    const notRouted = preset({ slug: 'example-archived-exam' });
    const settings: PublicSettings = {
      ...defaultPublicSettings(),
      publishedPresets: [
        { kind: 'exam', slug: 'example-exam' },
        { kind: 'passport', slug: 'example-passport' },
        { kind: 'exam', slug: 'example-missing-exam' },
      ],
    };
    const listed = paths(settings, WITH_PASSPORT, {
      presets: [exam, passport, notRouted],
      guideReviews: GUIDE_REVIEWS,
    });
    expect(listed.filter((path) => /^\/(?:exams|passport-visa-photo)\/./u.test(path))).toEqual([
      '/exams/example-exam',
      '/passport-visa-photo/example-passport',
    ]);
  });

  it('carry the day each page was last reviewed or changed, and no date where none is known', () => {
    const settings: PublicSettings = {
      ...withEffectiveDate('2026-12-01'),
      publishedPresets: [{ kind: 'exam', slug: 'example-exam' }],
    };
    const reviews = new Map(GUIDE_REVIEWS).set('kb-pixels-and-dpi', '2026-12-05');
    const pages = indexablePages(settings, NO_PASSPORT, {
      presets: [preset({})],
      guideReviews: reviews,
    });
    const dates = new Map(pages.map((page) => [page.path, page.lastModified]));
    for (const path of ['/', '/image-tools', '/exams', '/guides', '/about', '/contact'] as const) {
      expect(dates.get(path), path).toBeNull();
    }
    expect(dates.get('/compress-pdf')).toBe(getTool('compress-pdf').lastReviewed);
    expect(dates.get('/resize-image-to-20kb')).toBe(
      PRESET_PAGE_BY_SLUG.get('resize-image-to-20kb')?.lastReviewed,
    );
    expect(dates.get('/exams/example-exam')).toBe('2026-12-03T09:30:00.000Z');
    expect(dates.get('/guides/kb-pixels-and-dpi')).toBe('2026-12-05');
    expect(dates.get('/guides/scan-signature-with-phone')).toBe('2026-12-11');
    for (const path of ['/privacy', '/terms', '/disclaimer', '/cookies'] as const) {
      expect(dates.get(path), path).toBe('2026-12-01');
    }
    const undated = indexablePages(withEffectiveDate(null), NO_PASSPORT, NOTHING_PUBLISHED);
    expect(
      undated.filter((page) => page.kind === 'legal').map((page) => page.lastModified),
    ).toEqual([null, null, null, null, null, null]);
  });
});

describe('sitemap entries', () => {
  it('list every page in every locale with all language versions', () => {
    const pages = indexablePages(withEffectiveDate('2026-12-01'), NO_PASSPORT, NOTHING_PUBLISHED);
    const entries = sitemapEntries(SITE, pages);
    expect(entries).toHaveLength(pages.length * 2);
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
    expect(
      entries.find((entry) => entry.url === 'https://forms.example/hi/guides/kb-pixels-and-dpi'),
    ).toEqual({
      url: 'https://forms.example/hi/guides/kb-pixels-and-dpi',
      lastModified: '2026-12-11',
      alternates: {
        languages: {
          en: 'https://forms.example/guides/kb-pixels-and-dpi',
          hi: 'https://forms.example/hi/guides/kb-pixels-and-dpi',
          'x-default': 'https://forms.example/guides/kb-pixels-and-dpi',
        },
      },
    });
    expect(new Set(entries.map((entry) => entry.url)).size).toBe(entries.length);
  });
});
