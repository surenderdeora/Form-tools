import { describe, expect, it } from 'vitest';
import { defaultPublicSettings, type PublicSettings } from '@formtools/shared/schemas/settings';
import { serializeJsonLd, SEO_LIMITS } from '@formtools/shared/seo';
import { alternateLanguages, composeTitle, pageMetadata, siteMetadata } from './metadata';
import { appleIconUrl, brandVersion, faviconUrl, logoFor, mediaUrl, ogImageUrl } from './site';
import {
  articleNode,
  breadcrumbNode,
  faqNode,
  jsonLdGraph,
  organizationId,
  organizationNode,
  webApplicationNode,
  websiteId,
  websiteNode,
} from './structured-data';

const SITE = 'https://example.org';
const LOGO_LIGHT = '/media/0123456789abcdef.png';
const LOGO_DARK = '/media/fedcba9876543210.webp';

function withBranding(branding: Partial<PublicSettings['branding']>): PublicSettings {
  const base = defaultPublicSettings();
  return { ...base, branding: { ...base.branding, ...branding } };
}

describe('site URLs', () => {
  it('versions generated brand images by the settings update time', () => {
    const settings = { ...defaultPublicSettings(), updatedAt: '2026-12-07T10:00:00.000Z' };
    const version = Date.parse(settings.updatedAt).toString(36);
    expect(brandVersion(settings)).toBe(version);
    expect(brandVersion({ ...settings, updatedAt: 'not a date' })).toBe('0');
    expect(ogImageUrl(SITE, settings)).toBe(`${SITE}/og.png?v=${version}`);
    expect(faviconUrl(SITE, settings)).toBe(`${SITE}/icon.png?v=${version}`);
    expect(appleIconUrl(SITE, settings)).toBe(`${SITE}/apple-icon.png?v=${version}`);
  });

  it('prefers uploaded media over generated images', () => {
    const settings = withBranding({ ogImage: LOGO_LIGHT, favicon: LOGO_DARK });
    expect(ogImageUrl(SITE, settings)).toBe(`${SITE}${LOGO_LIGHT}`);
    expect(faviconUrl(SITE, settings)).toBe(`${SITE}${LOGO_DARK}`);
    expect(appleIconUrl(SITE, settings)).toBe(`${SITE}${LOGO_DARK}`);
    expect(mediaUrl(SITE, 'media/a.png')).toBe(`${SITE}/media/a.png`);
  });

  it('falls back to the other theme logo, then to the monogram', () => {
    expect(logoFor(withBranding({ logoLight: LOGO_LIGHT }), 'dark')).toBe(LOGO_LIGHT);
    expect(logoFor(withBranding({ logoDark: LOGO_DARK }), 'light')).toBe(LOGO_DARK);
    expect(logoFor(withBranding({ logoLight: LOGO_LIGHT, logoDark: LOGO_DARK }), 'dark')).toBe(
      LOGO_DARK,
    );
    expect(logoFor(defaultPublicSettings(), 'light')).toBeNull();
  });
});

describe('page metadata', () => {
  it('appends the site name only while the title fits the limit', () => {
    expect(composeTitle('Compress PDF', 'Site Name')).toBe('Compress PDF | Site Name');
    const long = 'x'.repeat(SEO_LIMITS.titleMax - 5);
    expect(composeTitle(long, 'Site Name')).toBe(long);
  });

  it('lists every locale plus x-default as absolute alternates', () => {
    expect(alternateLanguages(SITE, '/compress-pdf')).toEqual({
      en: `${SITE}/compress-pdf`,
      hi: `${SITE}/hi/compress-pdf`,
      'x-default': `${SITE}/compress-pdf`,
    });
    expect(alternateLanguages(SITE, '/')).toEqual({
      en: `${SITE}/`,
      hi: `${SITE}/hi`,
      'x-default': `${SITE}/`,
    });
  });

  it('builds canonical, hreflang, Open Graph and Twitter data for indexable pages', () => {
    const settings = defaultPublicSettings();
    const metadata = pageMetadata({
      locale: 'hi',
      path: '/merge-pdf',
      title: 'PDF जोड़ें',
      description: 'कई PDF फ़ाइलों को एक में जोड़ें।',
      siteUrl: SITE,
      settings,
    });
    expect(metadata.title).toEqual({ absolute: 'PDF जोड़ें | Site Name' });
    expect(metadata.alternates?.canonical).toBe(`${SITE}/hi/merge-pdf`);
    expect(metadata.alternates?.languages).toEqual(alternateLanguages(SITE, '/merge-pdf'));
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({
      type: 'website',
      url: `${SITE}/hi/merge-pdf`,
      siteName: 'Site Name',
      locale: 'hi_IN',
      alternateLocale: ['en_IN'],
    });
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image', title: 'PDF जोड़ें' });
  });

  it('marks non-indexable pages noindex and leaves out alternates', () => {
    const metadata = pageMetadata({
      locale: 'en',
      path: '/search',
      title: 'Search tools',
      description: 'Search every tool.',
      siteUrl: SITE,
      settings: defaultPublicSettings(),
      indexable: false,
      type: 'article',
    });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates).toEqual({ canonical: `${SITE}/search` });
    expect(metadata.openGraph).toMatchObject({ type: 'article' });
  });

  it('adds verification tags and the AdSense account only when they are set', () => {
    const empty = siteMetadata(SITE, defaultPublicSettings());
    expect(empty.verification).toEqual({});
    expect(empty.metadataBase).toEqual(new URL(SITE));
    const base = defaultPublicSettings();
    const configured = siteMetadata(SITE, {
      ...base,
      seo: {
        ...base.seo,
        googleVerification: 'google-token-123',
        bingVerification: 'bing-token-456',
        yandexVerification: 'yandex-token-789',
      },
      ads: { ...base.ads, publisherId: 'ca-pub-1234567890123456' },
    });
    expect(configured.verification).toEqual({
      google: 'google-token-123',
      yandex: 'yandex-token-789',
      other: {
        'msvalidate.01': 'bing-token-456',
        'google-adsense-account': 'ca-pub-1234567890123456',
      },
    });
  });
});

describe('structured data', () => {
  it('describes the organization with only the facts that are set', () => {
    expect(organizationNode(SITE, defaultPublicSettings())).toEqual({
      '@type': 'Organization',
      '@id': organizationId(SITE),
      name: 'Site Name',
      url: `${SITE}/`,
    });
    const settings = withBranding({
      siteName: 'Form Helper',
      logoLight: LOGO_LIGHT,
      contactEmail: 'help@example.org',
      socialLinks: { x: 'https://x.com/formhelper' },
    });
    expect(organizationNode(SITE, settings)).toMatchObject({
      name: 'Form Helper',
      logo: `${SITE}${LOGO_LIGHT}`,
      sameAs: ['https://x.com/formhelper'],
      email: 'help@example.org',
    });
  });

  it('describes the website per locale and links it to the organization', () => {
    expect(websiteNode(SITE, defaultPublicSettings(), 'hi')).toEqual({
      '@type': 'WebSite',
      '@id': websiteId(SITE, 'hi'),
      name: 'Site Name',
      url: `${SITE}/hi`,
      inLanguage: 'hi',
      publisher: { '@id': organizationId(SITE) },
    });
    expect(websiteNode(SITE, withBranding({ tagline: 'Forms made easy' }), 'en')).toMatchObject({
      description: 'Forms made easy',
      url: `${SITE}/`,
    });
  });

  it('numbers breadcrumbs from one and wraps FAQs as questions', () => {
    const graph = jsonLdGraph([
      breadcrumbNode([
        { name: 'Home', url: `${SITE}/` },
        { name: 'PDF tools', url: `${SITE}/pdf-tools` },
      ]),
      faqNode([{ question: 'Is it free?', answer: 'Yes.' }]),
    ]);
    expect(graph).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
            { '@type': 'ListItem', position: 2, name: 'PDF tools', item: `${SITE}/pdf-tools` },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'Is it free?',
              acceptedAnswer: { '@type': 'Answer', text: 'Yes.' },
            },
          ],
        },
      ],
    });
  });

  it('describes a tool as a free web application of the organization, never rated', () => {
    const url = `${SITE}/hi/compress-pdf`;
    const node = webApplicationNode(SITE, {
      url,
      name: 'PDF कंप्रेस करें',
      description: 'PDF को चुनी हुई साइज़ तक छोटा करें।',
      locale: 'hi',
      category: 'pdf',
    });
    expect(node).toEqual({
      '@type': 'WebApplication',
      '@id': `${url}#tool`,
      name: 'PDF कंप्रेस करें',
      description: 'PDF को चुनी हुई साइज़ तक छोटा करें।',
      url,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      inLanguage: 'hi',
      publisher: { '@id': organizationId(SITE) },
    });
    expect(
      webApplicationNode(SITE, {
        url,
        name: 'Crop',
        description: 'Crop.',
        locale: 'en',
        category: 'image',
      }),
    ).toMatchObject({ applicationCategory: 'MultimediaApplication', inLanguage: 'en' });
    expect(node).not.toHaveProperty('aggregateRating');
    expect(node).not.toHaveProperty('review');
  });

  it('describes a guide as an article by the organization, dated by its review', () => {
    const url = `${SITE}/guides/kb-pixels-and-dpi`;
    expect(
      articleNode(SITE, {
        url,
        headline: 'KB, pixels and DPI',
        description: 'Forms ask for three different things.',
        locale: 'en',
        dateModified: '2026-12-11',
      }),
    ).toEqual({
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: 'KB, pixels and DPI',
      description: 'Forms ask for three different things.',
      url,
      mainEntityOfPage: url,
      inLanguage: 'en',
      dateModified: '2026-12-11',
      author: { '@id': organizationId(SITE) },
      publisher: { '@id': organizationId(SITE) },
    });
    const bare = articleNode(SITE, {
      url,
      headline: 'KB, pixels and DPI',
      description: null,
      locale: 'en',
      dateModified: '2026-12-11',
    });
    expect(bare).not.toHaveProperty('description');
  });

  it('can never close the script element it is embedded in', () => {
    const html = serializeJsonLd(faqNode([{ question: '</script><b>', answer: 'a & b' }]));
    expect(html).not.toContain('</script>');
    expect(html).not.toContain('&');
  });
});
