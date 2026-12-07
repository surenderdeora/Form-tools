/**
 * Page metadata (AGENTS.md §8): unique title and description, canonical URL, hreflang
 * alternates (en, hi, x-default), Open Graph and Twitter cards. Every page builds its metadata
 * here so the rules live in one place.
 */
import type { Metadata } from 'next';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { absoluteUrl, localizePath, type AppPath } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import { graphemeLength, SEO_LIMITS } from '@formtools/shared/seo';
import { appleIconUrl, faviconUrl, OG_IMAGE_SIZE, ogImageUrl } from './site';

export const TITLE_SEPARATOR = ' | ';

/**
 * `{page} | {site}` while that fits in the title limit; otherwise the page title alone (it is
 * already unique and the site name is shown by search engines separately).
 */
export function composeTitle(pageTitle: string, siteName: string): string {
  const full = `${pageTitle}${TITLE_SEPARATOR}${siteName}`;
  return graphemeLength(full) <= SEO_LIMITS.titleMax ? full : pageTitle;
}

/** Absolute URL of a locale-neutral path in every locale, plus x-default (the default locale). */
export function alternateLanguages(siteUrl: string, path: AppPath): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) {
    languages[LOCALE_META[locale].htmlLang] = absoluteUrl(siteUrl, localizePath(locale, path));
  }
  languages['x-default'] = absoluteUrl(siteUrl, localizePath(DEFAULT_LOCALE, path));
  return languages;
}

export interface PageMetadataInput {
  readonly locale: Locale;
  /** Locale-neutral path of the page (`/compress-pdf`, not `/hi/compress-pdf`). */
  readonly path: AppPath;
  readonly title: string;
  readonly description: string;
  readonly siteUrl: string;
  readonly settings: PublicSettings;
  /** `false` adds `noindex` and leaves out hreflang alternates (search, offline, thin hubs). */
  readonly indexable?: boolean;
  readonly type?: 'website' | 'article';
}

export function pageMetadata(input: PageMetadataInput): Metadata {
  const { locale, settings, siteUrl } = input;
  const indexable = input.indexable ?? true;
  const siteName = settings.branding.siteName;
  const title = composeTitle(input.title, siteName);
  const canonical = absoluteUrl(siteUrl, localizePath(locale, input.path));
  const image = ogImageUrl(siteUrl, settings);
  return {
    title: { absolute: title },
    description: input.description,
    alternates: indexable
      ? { canonical, languages: alternateLanguages(siteUrl, input.path) }
      : { canonical },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: input.type ?? 'website',
      url: canonical,
      siteName,
      title: input.title,
      description: input.description,
      locale: LOCALE_META[locale].ogLocale,
      alternateLocale: LOCALES.filter((other) => other !== locale).map(
        (other) => LOCALE_META[other].ogLocale,
      ),
      images: [{ url: image, ...OG_IMAGE_SIZE, alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: input.title,
      description: input.description,
      images: [image],
    },
  };
}

/** Site-wide metadata from the root layout: icons, verification tags and the AdSense account. */
export function siteMetadata(siteUrl: string, settings: PublicSettings): Metadata {
  const { seo, ads, branding } = settings;
  const other: Record<string, string> = {};
  if (seo.bingVerification !== null) other['msvalidate.01'] = seo.bingVerification;
  // AdSense site verification is independent of ad serving (AGENTS.md §9).
  if (ads.publisherId !== null) other['google-adsense-account'] = ads.publisherId;
  return {
    metadataBase: new URL(siteUrl),
    applicationName: branding.siteName,
    icons: {
      icon: [{ url: faviconUrl(siteUrl, settings) }],
      apple: [{ url: appleIconUrl(siteUrl, settings) }],
    },
    verification: {
      ...(seo.googleVerification === null ? {} : { google: seo.googleVerification }),
      ...(seo.yandexVerification === null ? {} : { yandex: seo.yandexVerification }),
      ...(Object.keys(other).length === 0 ? {} : { other }),
    },
    formatDetection: { telephone: false, email: false, address: false },
  };
}
