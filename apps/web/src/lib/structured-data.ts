/**
 * JSON-LD builders (AGENTS.md §8). Structured data only describes content that is visible on
 * the page, and never includes ratings or reviews. Serialize with `serializeJsonLd` (escapes `<`).
 */
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { absoluteUrl, localizePath, ROUTES } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import type { ToolCategory } from '@formtools/shared/tools';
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

/** The schema.org application category of each kind of tool. */
const APPLICATION_CATEGORIES: Readonly<Record<ToolCategory, string>> = {
  image: 'MultimediaApplication',
  pdf: 'UtilitiesApplication',
  calculator: 'UtilitiesApplication',
};

export interface WebApplicationInput {
  /** Absolute URL of the page. */
  readonly url: string;
  /** The name the page gives the tool: its last breadcrumb. */
  readonly name: string;
  /** The one-sentence answer under the H1. */
  readonly description: string;
  readonly locale: Locale;
  readonly category: ToolCategory;
}

/**
 * The tool of a tool or size preset page: free and in the browser (AGENTS.md §8). It never
 * carries ratings or reviews, which the site does not have, so Google shows no app rich result
 * for it (ADR-0074).
 */
export function webApplicationNode(siteUrl: string, input: WebApplicationInput): JsonLdNode {
  return {
    '@type': 'WebApplication',
    '@id': `${input.url}#tool`,
    name: input.name,
    description: input.description,
    url: input.url,
    applicationCategory: APPLICATION_CATEGORIES[input.category],
    operatingSystem: 'Web',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    inLanguage: LOCALE_META[input.locale].htmlLang,
    publisher: { '@id': organizationId(siteUrl) },
  };
}

export interface ArticleInput {
  /** Absolute URL of the page. */
  readonly url: string;
  /** The H1. */
  readonly headline: string;
  /** The answer that opens the article, as plain text; null when it opens otherwise. */
  readonly description: string | null;
  readonly locale: Locale;
  /** The day the guide was last reviewed, as the page shows it. */
  readonly dateModified: string;
}

/** A guide, written and published by the site (AGENTS.md §8). */
export function articleNode(siteUrl: string, input: ArticleInput): JsonLdNode {
  return {
    '@type': 'Article',
    '@id': `${input.url}#article`,
    headline: input.headline,
    ...(input.description === null ? {} : { description: input.description }),
    url: input.url,
    mainEntityOfPage: input.url,
    inLanguage: LOCALE_META[input.locale].htmlLang,
    dateModified: input.dateModified,
    author: { '@id': organizationId(siteUrl) },
    publisher: { '@id': organizationId(siteUrl) },
  };
}

export function jsonLdGraph(nodes: readonly JsonLdNode[]): JsonLdNode {
  return { '@context': 'https://schema.org', '@graph': nodes };
}
