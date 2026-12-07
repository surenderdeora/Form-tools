/**
 * JSON-LD builders (AGENTS.md §8). Structured data only describes content that is visible on
 * the page, and never includes ratings or reviews. Serialize with `serializeJsonLd` (escapes `<`).
 */
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { absoluteUrl, localizePath, ROUTES } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import { logoFor, mediaUrl } from './site';

export type JsonLdNode = Readonly<Record<string, unknown>>;

export function organizationId(siteUrl: string): string {
  return `${siteUrl}/#organization`;
}

export function websiteId(siteUrl: string, locale: Locale): string {
  return `${absoluteUrl(siteUrl, localizePath(locale, ROUTES.home()))}#website`;
}

export function organizationNode(siteUrl: string, settings: PublicSettings): JsonLdNode {
  const { branding } = settings;
  const logo = logoFor(settings, 'light');
  const sameAs = Object.values(branding.socialLinks).filter(
    (link): link is string => typeof link === 'string',
  );
  return {
    '@type': 'Organization',
    '@id': organizationId(siteUrl),
    name: branding.siteName,
    url: absoluteUrl(siteUrl, ROUTES.home()),
    ...(logo === null ? {} : { logo: mediaUrl(siteUrl, logo) }),
    ...(sameAs.length === 0 ? {} : { sameAs }),
    ...(branding.contactEmail === null ? {} : { email: branding.contactEmail }),
  };
}

export function websiteNode(siteUrl: string, settings: PublicSettings, locale: Locale): JsonLdNode {
  const { branding } = settings;
  return {
    '@type': 'WebSite',
    '@id': websiteId(siteUrl, locale),
    name: branding.siteName,
    ...(branding.tagline === '' ? {} : { description: branding.tagline }),
    url: absoluteUrl(siteUrl, localizePath(locale, ROUTES.home())),
    inLanguage: LOCALE_META[locale].htmlLang,
    publisher: { '@id': organizationId(siteUrl) },
  };
}

export interface Crumb {
  readonly name: string;
  /** Absolute URL. */
  readonly url: string;
}

export function breadcrumbNode(crumbs: readonly Crumb[]): JsonLdNode {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

export interface Faq {
  readonly question: string;
  readonly answer: string;
}

export function faqNode(faqs: readonly Faq[]): JsonLdNode {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

export function jsonLdGraph(nodes: readonly JsonLdNode[]): JsonLdNode {
  return { '@context': 'https://schema.org', '@graph': nodes };
}
