import { describe, expect, it } from 'vitest';
import {
  AD_ELIGIBLE_PAGE_TYPES,
  AD_SLOT_IDS,
  AD_SLOTS,
  adsSettingsSchema,
  adsTxtLineFor,
  buildAdsTxt,
  enabledSlotsFor,
  isAdScriptAllowed,
  validateAdsTxt,
  type AdsSettings,
} from './ads';
import { IMAGE_OUTPUT_LIMITS, NAME_DATE_STRIP, SIGNATURE_LIMITS } from './constants';
import { PAGE_TYPE_ATTRIBUTE, PAGE_TYPES, pageTypeAttribute } from './page-types';
import {
  analyticsEventSchema,
  eventBatchSchema,
  pingSchema,
  sanitizeErrorMessage,
  sanitizeSearchQuery,
} from './events';
import { HUBS, RESERVED_SEGMENTS } from './routes';
import {
  buildRobotsTxt,
  checkMetaLengths,
  DEFAULT_CRAWLER_POLICY,
  codePointLength,
  graphemeLength,
  serializeJsonLd,
  TRAINING_AGENTS,
  truncateGraphemes,
} from './seo';
import { classifySource, hostMatches, hostPatternSpecificity } from './sources';
import {
  ALL_TOOLS,
  buildSearchIndex,
  getTool,
  isToolSlug,
  isToolVisible,
  MAX_PRESET_PAGES,
  presetPagesForTool,
  relatedTools,
  resolveToolPage,
  SIZE_PRESET_PAGES,
  staticToolPaths,
  STRIP_DATE_FORMATS,
  TOOL_PAGE_SLUGS,
  TOOL_SLUGS,
  toolsForHub,
  visibilityOf,
} from './tools/index';

const withPassport = { hasPublishedPassportPresets: true };
const withoutPassport = { hasPublishedPassportPresets: false };

describe('tool registry', () => {
  it('has exactly one entry per slug, with valid related tools', () => {
    expect(ALL_TOOLS.map((tool) => tool.slug).sort()).toEqual([...TOOL_SLUGS].sort());
    for (const tool of ALL_TOOLS) {
      expect(tool.related.length).toBeGreaterThanOrEqual(2);
      expect(tool.related).not.toContain(tool.slug);
      for (const related of tool.related) expect(isToolSlug(related)).toBe(true);
      expect(tool.searchTerms.length).toBeGreaterThanOrEqual(4);
      expect(tool.lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(tool.defaults.engine).toBeTruthy();
      if (tool.defaults.engine === 'image-name-date') {
        expect(STRIP_DATE_FORMATS).toContain(tool.defaults.dateFormat);
        expect(tool.defaults.stripRatio).toBeGreaterThanOrEqual(NAME_DATE_STRIP.minRatio);
        expect(tool.defaults.stripRatio).toBeLessThanOrEqual(NAME_DATE_STRIP.maxRatio);
      }
      if (tool.defaults.engine === 'image-dpi') {
        expect(tool.defaults.dpi).toBeGreaterThanOrEqual(IMAGE_OUTPUT_LIMITS.minDpi);
        expect(tool.defaults.dpi).toBeLessThanOrEqual(IMAGE_OUTPUT_LIMITS.maxDpi);
        expect(tool.defaults.quality).toBeGreaterThan(0);
        expect(tool.defaults.quality).toBeLessThanOrEqual(1);
      }
      if (tool.defaults.engine === 'signature') {
        expect(tool.defaults.paddingPx).toBeLessThanOrEqual(SIGNATURE_LIMITS.maxPaddingPx);
        expect(tool.defaults.threshold ?? 0).toBeLessThanOrEqual(SIGNATURE_LIMITS.maxThreshold);
      }
    }
    expect(() => getTool('nope' as never)).toThrow();
  });

  it('keeps preset pages within the v1 cap, unique and collision-free', () => {
    expect(SIZE_PRESET_PAGES.length).toBeLessThanOrEqual(MAX_PRESET_PAGES);
    const slugs = [
      ...SIZE_PRESET_PAGES.map((page) => page.slug),
      ...TOOL_SLUGS,
      ...RESERVED_SEGMENTS,
    ];
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(
      SIZE_PRESET_PAGES.filter((page) => page.kind === 'image-pixels').length,
    ).toBeLessThanOrEqual(3);
    for (const page of SIZE_PRESET_PAGES) {
      expect(page.slug).toMatch(/^[a-z0-9-]+$/);
      expect(isToolSlug(page.tool)).toBe(true);
    }
    expect(SIZE_PRESET_PAGES.map((page) => page.slug)).toContain('resize-image-to-1mb');
    expect(SIZE_PRESET_PAGES.map((page) => page.slug)).toContain('compress-pdf-to-1mb');
  });

  it('names every tool and preset page once among the generated pages (ADR-0064)', () => {
    expect([...TOOL_PAGE_SLUGS].sort()).toEqual(
      [...TOOL_SLUGS, ...SIZE_PRESET_PAGES.map((page) => page.slug)].sort(),
    );
    expect(new Set(TOOL_PAGE_SLUGS).size).toBe(TOOL_PAGE_SLUGS.length);
    for (const slug of TOOL_PAGE_SLUGS) expect(resolveToolPage(slug), slug).not.toBeNull();
  });

  it('counts a published passport or visa preset, never an exam, for the passport tools', () => {
    expect(visibilityOf([])).toEqual(withoutPassport);
    expect(visibilityOf([{ kind: 'exam' }])).toEqual(withoutPassport);
    expect(visibilityOf([{ kind: 'exam' }, { kind: 'visa' }])).toEqual(withPassport);
    expect(visibilityOf([{ kind: 'passport' }])).toEqual(withPassport);
  });

  it('hides the passport photo maker until a passport preset is published', () => {
    const passport = getTool('passport-photo-maker');
    expect(isToolVisible(passport, withoutPassport)).toBe(false);
    expect(isToolVisible(passport, withPassport)).toBe(true);
    expect(toolsForHub('passport-visa-photo', withoutPassport)).toHaveLength(0);
    expect(toolsForHub('passport-visa-photo', withPassport).map((tool) => tool.slug)).toEqual([
      'passport-photo-maker',
    ]);
    expect(relatedTools('crop-image', withoutPassport).map((tool) => tool.slug)).not.toContain(
      'passport-photo-maker',
    );
    expect(staticToolPaths('en', withoutPassport)).not.toContain('/passport-photo-maker');
    expect(staticToolPaths('hi', withPassport)).toContain('/hi/passport-photo-maker');
  });

  it('lists every hub tool in popularity order', () => {
    for (const hub of HUBS) {
      const tools = toolsForHub(hub, withPassport);
      const order = tools.map((tool) => tool.popularity);
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
    expect(toolsForHub('pdf-tools', withPassport)[0]?.slug).toBe('compress-pdf');
  });

  it('resolves tool and preset pages and builds a search index', () => {
    expect(resolveToolPage('compress-pdf')?.kind).toBe('tool');
    const preset = resolveToolPage('resize-image-to-20kb');
    expect(preset?.kind).toBe('preset');
    expect(resolveToolPage('unknown-page')).toBeNull();
    expect(presetPagesForTool('compress-pdf').map((page) => page.slug)[0]).toBe(
      'compress-pdf-to-100kb',
    );
    const index = buildSearchIndex(withoutPassport);
    expect(index.some((entry) => entry.slug === 'passport-photo-maker')).toBe(false);
    expect(index.some((entry) => entry.terms.includes('photo ka size kam karna'))).toBe(true);
  });
});

describe('seo', () => {
  it('builds robots.txt that never mentions the admin path and blocks chosen agents', () => {
    const open = buildRobotsTxt('https://example.com', DEFAULT_CRAWLER_POLICY);
    expect(open).toContain('Disallow: /api');
    expect(open).toContain('Disallow: /search');
    expect(open).toContain('Disallow: /hi/search');
    expect(open).toContain('Sitemap: https://example.com/sitemap.xml');
    expect(open).not.toContain('GPTBot');
    const blocked = buildRobotsTxt('https://example.com', { blockedAgents: [...TRAINING_AGENTS] });
    expect(blocked).toContain('User-agent: GPTBot\nDisallow: /');
    expect(blocked).toContain('User-agent: CCBot\nDisallow: /');
  });

  it('escapes JSON-LD so it cannot break out of the script tag', () => {
    const json = serializeJsonLd({ name: '</script><script>alert(1)</script>&\u2028' });
    expect(json).not.toContain('<');
    expect(json).not.toContain('>');
    expect(json).toContain('\\u003c/script\\u003e');
    expect(JSON.parse(json)).toEqual({ name: '</script><script>alert(1)</script>&\u2028' });
  });

  it('checks title and description lengths', () => {
    expect(checkMetaLengths('Resize image to KB online', 'x'.repeat(120))).toEqual([]);
    expect(checkMetaLengths('', '')).toEqual([
      { field: 'title', problem: 'empty' },
      { field: 'description', problem: 'empty' },
    ]);
    expect(checkMetaLengths('t'.repeat(61), 'd'.repeat(156))).toEqual([
      { field: 'title', problem: 'too_long' },
      { field: 'description', problem: 'too_long' },
    ]);
    expect(checkMetaLengths('Fine title here', 'short')).toEqual([
      { field: 'description', problem: 'too_short' },
    ]);
    expect(checkMetaLengths('Tiny', 'x'.repeat(120))).toEqual([
      { field: 'title', problem: 'too_short' },
    ]);
  });

  it('measures Hindi by user-perceived characters, not code points', () => {
    // "हिंदी" is 5 code points but 2 grapheme clusters (हिं + दी).
    expect('हिंदी'.length).toBe(5);
    expect(graphemeLength('हिंदी')).toBe(2);
    expect(graphemeLength('👍🏽 ok')).toBe(4);
    expect(truncateGraphemes('हिंदी टूल', 20)).toBe('हिंदी टूल');
    expect(truncateGraphemes('Resize photos for forms', 10)).toBe('Resize ph…');
    expect(truncateGraphemes('Resize photos', 8)).toBe('Resize…');
    // 'हिंदी' is two user-perceived characters: हिं + दी.
    expect(truncateGraphemes('हिंदी टूल', 3)).toBe('हिंदी…');
    // Counted in code points, the cut still falls between graphemes: हिं is 3, दी is 2.
    expect(codePointLength('हिंदी')).toBe(5);
    expect(truncateGraphemes('हिंदी टूल', 5, codePointLength)).toBe('हिं…');
    expect(truncateGraphemes('Form Ready Tools Online', 16, codePointLength)).toBe(
      'Form Ready Tool…',
    );
    expect(truncateGraphemes('Short', 16, codePointLength)).toBe('Short');
    const hindiTitle = 'फोटो का साइज़ KB में कम करें — ऑनलाइन और मुफ़्त';
    expect(hindiTitle.length).toBeGreaterThan(graphemeLength(hindiTitle));
    expect(checkMetaLengths(hindiTitle, 'x'.repeat(120))).toEqual([]);
  });
});

describe('traffic sources', () => {
  const site = 'example.com';

  it('matches hosts, subdomains and any-TLD patterns', () => {
    expect(hostMatches('www.google.co.in', 'google.*')).toBe(true);
    expect(hostMatches('news.google.com', 'google.*')).toBe(true);
    expect(hostMatches('google.evil.example.com', 'google.*')).toBe(false);
    expect(hostMatches('mygoogle.com', 'google.*')).toBe(false);
    expect(hostMatches('m.facebook.com', 'facebook.com')).toBe(true);
    expect(hostMatches('notfacebook.com', 'facebook.com')).toBe(false);
  });

  it('classifies AI assistants as a first-class source', () => {
    expect(classifySource({ referrer: 'https://chatgpt.com/', siteHost: site }).category).toBe(
      'ai',
    );
    expect(
      classifySource({ referrer: 'https://www.perplexity.ai/search?q=x', siteHost: site }),
    ).toEqual({
      category: 'ai',
      referrerHost: 'perplexity.ai',
    });
    expect(
      classifySource({ referrer: null, utmSource: 'chatgpt.com', siteHost: site }).category,
    ).toBe('ai');
  });

  it('classifies search, social, email, referral and direct', () => {
    expect(classifySource({ referrer: 'https://www.google.com/', siteHost: site }).category).toBe(
      'search',
    );
    expect(classifySource({ referrer: 'https://l.facebook.com/', siteHost: site }).category).toBe(
      'social',
    );
    expect(classifySource({ referrer: 'https://mail.google.com/', siteHost: site }).category).toBe(
      'email',
    );
    expect(
      classifySource({ referrer: 'https://gemini.google.com/app', siteHost: site }).category,
    ).toBe('ai');
    expect(
      classifySource({ referrer: 'https://news.google.co.in/', siteHost: site }).category,
    ).toBe('search');
    expect(hostPatternSpecificity('google.*')).toBeLessThan(
      hostPatternSpecificity('mail.google.com'),
    );
    expect(classifySource({ referrer: null, utmMedium: 'email', siteHost: site }).category).toBe(
      'email',
    );
    expect(classifySource({ referrer: 'https://blog.example.org/post', siteHost: site })).toEqual({
      category: 'referral',
      referrerHost: 'blog.example.org',
    });
    expect(classifySource({ referrer: 'https://www.example.com/a', siteHost: site }).category).toBe(
      'direct',
    );
    expect(classifySource({ referrer: '', siteHost: site }).category).toBe('direct');
    expect(classifySource({ referrer: 'not a url', siteHost: site }).category).toBe('direct');
    expect(classifySource({ referrer: 'javascript:alert(1)', siteHost: site }).category).toBe(
      'direct',
    );
    expect(
      classifySource({ referrer: null, utmSource: 'partner-site', siteHost: site }).category,
    ).toBe('referral');
  });
});

describe('analytics events', () => {
  const base = { ts: 1_700_000_000_000, path: '/compress-pdf' };

  it('accepts well-formed batches and rejects oversize or malformed ones', () => {
    const batch = {
      v: 1,
      events: [
        { name: 'pageview', ...base, locale: 'en', referrer: 'https://google.com/' },
        {
          name: 'process_success',
          ...base,
          tool: 'compress-pdf',
          ms: 1200,
          inSizeBucket: '<1024KB',
          outSizeBucket: '<200KB',
        },
        { name: 'process_error', ...base, tool: 'compress-pdf', code: 'PDF_ENCRYPTED' },
        { name: 'vitals', ...base, metric: 'LCP', value: 1800, rating: 'good' },
        { name: 'scroll', ...base, depth: 75 },
      ],
    };
    expect(eventBatchSchema.safeParse(batch).success).toBe(true);
    expect(eventBatchSchema.safeParse({ ...batch, events: [] }).success).toBe(false);
    expect(
      eventBatchSchema.safeParse({
        ...batch,
        events: Array.from({ length: 21 }, () => batch.events[0]),
      }).success,
    ).toBe(false);
    expect(analyticsEventSchema.safeParse({ name: 'scroll', ...base, depth: 60 }).success).toBe(
      false,
    );
    expect(
      analyticsEventSchema.safeParse({
        name: 'pageview',
        ...base,
        path: '/x?email=a@b.co',
        locale: 'en',
      }).success,
    ).toBe(false);
    expect(
      analyticsEventSchema.safeParse({ name: 'process_error', ...base, tool: 'x', code: 'MADE_UP' })
        .success,
    ).toBe(false);
    expect(pingSchema.safeParse({ v: 1, path: '/' }).success).toBe(true);
    expect(pingSchema.safeParse({ v: 1, path: '/', aid: 'not-a-uuid' }).success).toBe(false);
  });

  it('strips personal data from free text', () => {
    expect(sanitizeSearchQuery('Photo Resize for ravi@mail.com 9876543210')).toBe(
      'photo resize for [email] [number]',
    );
    expect(sanitizeErrorMessage('Failed at https://x.io/a?token=1  now')).toBe(
      'Failed at [url] now',
    );
    expect(sanitizeSearchQuery('a'.repeat(100))).toHaveLength(64);
  });
});

describe('ads', () => {
  const enabled: AdsSettings = adsSettingsSchema.parse({
    enabled: true,
    publisherId: 'ca-pub-1234567890123456',
    slots: {
      content_1: { enabled: true, adUnitId: '1111111111' },
      content_2: { enabled: true, adUnitId: '2222222222' },
      content_3: { enabled: true, adUnitId: '3333333333' },
      rail_sticky: { enabled: true, adUnitId: '4444444444' },
    },
  });

  it('marks page roots with their type', () => {
    expect(pageTypeAttribute('not-found')).toEqual({ [PAGE_TYPE_ATTRIBUTE]: 'not-found' });
    expect(PAGE_TYPE_ATTRIBUTE).toBe('data-page-type');
    expect(new Set(PAGE_TYPES).size).toBe(PAGE_TYPES.length);
    for (const type of AD_ELIGIBLE_PAGE_TYPES) expect(PAGE_TYPES).toContain(type);
  });

  it('defaults to fully off', () => {
    const settings = adsSettingsSchema.parse({});
    expect(settings.enabled).toBe(false);
    expect(settings.autoAds || settings.anchorAds || settings.vignetteAds).toBe(false);
    expect(isAdScriptAllowed({ pageType: 'tool', settings, contentWords: 2000 })).toBe(false);
  });

  it('never allows ads on ineligible pages', () => {
    for (const pageType of [
      'admin',
      'setup',
      'auth',
      'error',
      'not-found',
      'contact',
      'search',
      'offline',
      'legal',
      'maintenance',
      'home',
      'hub',
    ] as const) {
      expect(enabledSlotsFor({ pageType, settings: enabled, contentWords: 5000 })).toEqual([]);
      expect(isAdScriptAllowed({ pageType, settings: enabled, contentWords: 5000 })).toBe(false);
    }
  });

  it('requires substantial content for content_2 and content_3', () => {
    expect(enabledSlotsFor({ pageType: 'tool', settings: enabled, contentWords: 100 })).toEqual([
      'content_1',
      'rail_sticky',
    ]);
    expect(enabledSlotsFor({ pageType: 'tool', settings: enabled, contentWords: 900 })).toEqual([
      'content_1',
      'content_2',
      'rail_sticky',
    ]);
    expect(enabledSlotsFor({ pageType: 'guide', settings: enabled, contentWords: 900 })).toEqual([
      'content_3',
      'rail_sticky',
    ]);
    const noPublisher = { ...enabled, publisherId: null };
    expect(enabledSlotsFor({ pageType: 'tool', settings: noPublisher, contentWords: 900 })).toEqual(
      [],
    );
    const noUnit = {
      ...enabled,
      slots: { ...enabled.slots, content_1: { enabled: true, adUnitId: null } },
    };
    expect(enabledSlotsFor({ pageType: 'tool', settings: noUnit, contentWords: 10 })).toEqual([
      'rail_sticky',
    ]);
    expect(AD_SLOT_IDS.every((id) => AD_SLOTS[id].id === id)).toBe(true);
  });

  it('builds and validates ads.txt', () => {
    expect(adsTxtLineFor('ca-pub-1234567890123456')).toBe(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0',
    );
    expect(
      validateAdsTxt('google.com, pub-1, DIRECT, f08c47fec0942fa0\n# note\ncontact=me@x.com\n'),
    ).toEqual([]);
    expect(validateAdsTxt('google.com pub-1 DIRECT')).toEqual([
      { line: 1, message: 'expected: domain, account id, DIRECT or RESELLER[, certification id]' },
    ]);
    expect(adsSettingsSchema.safeParse({ publisherId: 'pub-123' }).success).toBe(false);
  });

  it('writes the ads.txt file only once there is something to declare', () => {
    expect(buildAdsTxt({ publisherId: null, adsTxtExtra: '' })).toBeNull();
    expect(buildAdsTxt({ publisherId: null, adsTxtExtra: ' \n\r\n ' })).toBeNull();
    expect(buildAdsTxt({ publisherId: 'ca-pub-1234567890123456', adsTxtExtra: '' })).toBe(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n',
    );
    expect(
      buildAdsTxt({
        publisherId: 'ca-pub-1234567890123456',
        adsTxtExtra: '  example.com, 42, RESELLER\r\n\n# managed by us\n',
      }),
    ).toBe(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\nexample.com, 42, RESELLER\n# managed by us\n',
    );
  });
});
