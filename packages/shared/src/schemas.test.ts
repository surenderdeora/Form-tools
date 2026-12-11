import { describe, expect, it } from 'vitest';
import en from './i18n/messages/en.json';
import hi from './i18n/messages/hi.json';
import { ERROR_CODE_LIST } from './errors';
import { compareCatalogs, flattenCatalog, placeholderNames } from './i18n/catalog';
import { localizedPart, localizedTextSchema, pickLocalized, slugSchema } from './schemas/common';
import { contactRequestSchema } from './schemas/contact';
import { guideSchema, toolContentOverrideSchema, toolPageContentSchema } from './schemas/content';
import {
  canTransition,
  missingVerificationFields,
  presetBaseSchema,
  presetSpecSchema,
  type PresetInput,
} from './schemas/presets';
import {
  brandingSettingsSchema,
  defaultPublicSettings,
  generalSettingsSchema,
  INTEGRATION_SECRET_NAMES,
  integrationsSettingsSchema,
  publicSettingsSchema,
  seoSettingsSchema,
  SETTINGS_KEYS,
} from './schemas/settings';
import { featureFlagOverridesSchema } from './feature-flags';

describe('message catalogs', () => {
  it('en and hi have identical keys and placeholders', () => {
    expect(compareCatalogs({ locale: 'en', catalog: en }, [{ locale: 'hi', catalog: hi }])).toEqual(
      [],
    );
  });

  it('every error code has a message', () => {
    const keys = flattenCatalog(en).messages;
    for (const code of ERROR_CODE_LIST) expect(keys.has(`errors.${code}`)).toBe(true);
  });

  it('extracts ICU placeholders, including plurals and escapes', () => {
    expect(placeholderNames('Wait {minutes, plural, one {# minute} other {# minutes}}')).toEqual([
      'minutes',
    ]);
    expect(placeholderNames('{a} and {b} and {a}')).toEqual(['a', 'b']);
    expect(placeholderNames("Use '{literal}' braces")).toEqual([]);
  });

  it('reports missing, extra, empty, invalid and mismatched entries', () => {
    const problems = compareCatalogs({ locale: 'en', catalog: { a: 'x {n}', b: 'y', c: '' } }, [
      { locale: 'hi', catalog: { a: 'x', d: 'z', c: 'ok', b: '', e: 5 } },
    ]);
    expect(problems).toEqual(
      expect.arrayContaining([
        { locale: 'en', key: 'c', problem: 'empty' },
        { locale: 'hi', key: 'e', problem: 'invalid' },
        { locale: 'hi', key: 'a', problem: 'placeholders', detail: 'expected {n} but found {}' },
        { locale: 'hi', key: 'b', problem: 'empty' },
        { locale: 'hi', key: 'd', problem: 'extra' },
      ]),
    );
  });
});

describe('common schemas', () => {
  it('validates slugs and localized text', () => {
    expect(slugSchema.safeParse('ssc-cgl-2026').success).toBe(true);
    expect(slugSchema.safeParse('SSC CGL').success).toBe(false);
    expect(slugSchema.safeParse('double--hyphen').success).toBe(false);
    expect(localizedTextSchema.safeParse({ hi: 'केवल हिंदी' }).success).toBe(false);
    const text = localizedTextSchema.parse({ en: 'Photo', hi: 'फोटो' });
    expect(pickLocalized(text, 'hi')).toBe('फोटो');
    expect(pickLocalized(localizedTextSchema.parse({ en: 'Photo' }), 'hi')).toBe('Photo');
    // A translation left empty in the admin falls back too, rather than leaving a blank.
    expect(pickLocalized(localizedTextSchema.parse({ en: 'Photo', hi: '  ' }), 'hi')).toBe('Photo');
    // A page marks the fallback with the language it is in.
    expect(localizedPart(text, 'hi')).toEqual({ text: 'फोटो', locale: 'hi' });
    expect(localizedPart(localizedTextSchema.parse({ en: 'Photo' }), 'hi')).toEqual({
      text: 'Photo',
      locale: 'en',
    });
  });
});

describe('settings schemas', () => {
  it('produces neutral defaults before setup', () => {
    const defaults = defaultPublicSettings();
    expect(defaults.branding.siteName).toBe('Site Name');
    expect(defaults.ads.enabled).toBe(false);
    expect(defaults.analyticsMode).toBe('cookieless');
    expect(publicSettingsSchema.safeParse(defaults).success).toBe(true);
    expect(SETTINGS_KEYS).toContain('branding');
  });

  it('keeps only the public Turnstile site key in integration settings', () => {
    expect(integrationsSettingsSchema.parse({})).toEqual({ turnstile: { siteKey: null } });
    expect(
      integrationsSettingsSchema.parse({ turnstile: { siteKey: '1x00000000000000000000AA' } })
        .turnstile.siteKey,
    ).toBe('1x00000000000000000000AA');
    expect(
      integrationsSettingsSchema.safeParse({ turnstile: { siteKey: '<script>' } }).success,
    ).toBe(false);
    expect(Object.values(INTEGRATION_SECRET_NAMES)).toContain('turnstile.secret-key');
  });

  it('rejects unsafe or malformed values', () => {
    expect(
      brandingSettingsSchema.safeParse({ logoLight: 'https://evil.test/logo.svg' }).success,
    ).toBe(false);
    expect(
      brandingSettingsSchema.safeParse({ logoLight: '/media/0123456789abcdef.png' }).success,
    ).toBe(true);
    expect(brandingSettingsSchema.safeParse({ brandColor: 'red' }).success).toBe(false);
    expect(brandingSettingsSchema.parse({ brandColor: '#0F766E' }).brandColor).toBe('#0f766e');
    expect(brandingSettingsSchema.safeParse({ socialLinks: { x: 'http://x.com/a' } }).success).toBe(
      false,
    );
    expect(generalSettingsSchema.safeParse({ timeZone: 'Nowhere/Land' }).success).toBe(false);
    expect(seoSettingsSchema.safeParse({ blockedCrawlers: ['GPTBot'] }).success).toBe(true);
    expect(seoSettingsSchema.safeParse({ blockedCrawlers: ['EvilBot'] }).success).toBe(false);
    expect(seoSettingsSchema.safeParse({ googleVerification: '<meta name="x">' }).success).toBe(
      false,
    );
    expect(featureFlagOverridesSchema.safeParse({ pwa: false }).success).toBe(true);
    expect(featureFlagOverridesSchema.safeParse({ unknownFlag: true }).success).toBe(false);
  });
});

describe('contact schema', () => {
  const valid = {
    name: 'Asha',
    email: 'asha@example.com',
    category: 'privacy-request',
    privacyRequestType: 'delete',
    message: 'Please delete my message history.',
    locale: 'hi',
  };

  it('accepts valid messages and rejects invalid fields', () => {
    expect(contactRequestSchema.safeParse(valid).success).toBe(true);
    expect(contactRequestSchema.safeParse({ ...valid, message: 'hi' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
  });

  it('lets a filled honeypot through validation so the API can discard it silently', () => {
    expect(contactRequestSchema.safeParse({ ...valid, website: 'spam.example' }).success).toBe(
      true,
    );
    expect(contactRequestSchema.safeParse({ ...valid, website: 'x'.repeat(501) }).success).toBe(
      false,
    );
  });

  it('requires a privacy request type exactly for privacy requests', () => {
    const { privacyRequestType: _omitted, ...withoutType } = valid;
    const missing = contactRequestSchema.safeParse(withoutType);
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.path).toEqual(['privacyRequestType']);
    expect(contactRequestSchema.safeParse({ ...valid, category: 'general' }).success).toBe(false);
    expect(contactRequestSchema.safeParse({ ...withoutType, category: 'general' }).success).toBe(
      true,
    );
  });
});

describe('preset workflow', () => {
  const spec = {
    kind: 'photo',
    formats: ['jpeg'],
    minKb: 20,
    maxKb: 50,
    widthPx: 200,
    heightPx: 230,
    widthMm: null,
    heightMm: null,
    dpi: null,
    background: 'white',
    notes: null,
  };

  it('allows only documented transitions', () => {
    expect(canTransition('DRAFT', 'VERIFIED')).toBe(true);
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransition('VERIFIED', 'PUBLISHED')).toBe(true);
    expect(canTransition('ARCHIVED', 'PUBLISHED')).toBe(false);
  });

  it('requires an official source, date and verifier before verification', () => {
    const preset: PresetInput = presetBaseSchema.parse({
      slug: 'example-exam',
      kind: 'exam',
      country: null,
      name: { en: 'Example exam' },
      conductingBody: { en: 'Example board' },
      specs: [spec],
      rejectionReasons: [],
      faqs: [],
      sourceUrl: null,
      sourceTitle: null,
      verifiedOn: null,
      verifiedBy: null,
    });
    expect(missingVerificationFields(preset)).toEqual([
      'sourceUrl',
      'sourceTitle',
      'verifiedOn',
      'verifiedBy',
    ]);
    expect(
      missingVerificationFields({
        ...preset,
        sourceUrl: 'https://example.gov.in/notice.pdf',
        sourceTitle: 'Notice',
        verifiedOn: '2026-12-01',
        verifiedBy: 'Editor',
      }),
    ).toEqual([]);
    expect(presetSpecSchema.safeParse({ ...spec, minKb: 60 }).success).toBe(false);
  });
});

describe('content schemas', () => {
  const content = {
    title: 'Compress PDF to a target size',
    description:
      'Shrink a PDF to the KB limit your form needs. Runs in your browser, so your file never leaves your device.',
    h1: 'Compress PDF',
    answer: 'Choose your PDF and a size limit; we shrink it in your browser.',
    howTo: ['Choose the PDF.', 'Pick the size limit.', 'Download the result.'],
    whyFail: [
      { problem: 'File too big', fix: 'Use target mode with your limit.' },
      { problem: 'Password set', fix: 'Remove the password first, then retry.' },
      { problem: 'Scanned pages', fix: 'Scan at 150 DPI in black and white.' },
    ],
    faqs: Array.from({ length: 5 }, (_, index) => ({
      question: `Question number ${index}?`,
      answer: `A clear and helpful answer ${index}.`,
    })),
  };

  it('validates tool page content and overrides', () => {
    expect(toolPageContentSchema.safeParse(content).success).toBe(true);
    expect(toolPageContentSchema.safeParse({ ...content, howTo: ['one'] }).success).toBe(false);
    expect(toolPageContentSchema.safeParse({ ...content, title: 'x'.repeat(61) }).success).toBe(
      false,
    );
    // 71 code units but 35 user-perceived characters: Hindi copy is measured fairly.
    const hindiTitle = 'फ़ोटो '.repeat(12).trim();
    expect(hindiTitle.length).toBeGreaterThan(60);
    expect(toolPageContentSchema.safeParse({ ...content, title: hindiTitle }).success).toBe(true);
    expect(toolContentOverrideSchema.safeParse({ title: 'A better title for this' }).success).toBe(
      true,
    );
    expect(toolContentOverrideSchema.safeParse({ faqs: [] }).success).toBe(false);
  });

  it('validates guides', () => {
    expect(
      guideSchema.safeParse({
        slug: 'kb-vs-pixels',
        title: 'KB vs pixels vs DPI explained',
        description: content.description,
        h1: 'KB, pixels and DPI',
        bodyMarkdown: 'x'.repeat(250),
        lastReviewed: '2026-12-06',
      }).success,
    ).toBe(true);
  });
});
