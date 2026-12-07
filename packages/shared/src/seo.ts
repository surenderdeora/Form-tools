/** SEO rules shared by page metadata, robots.txt, the admin content editor and tests. */
import { LOCALES } from './i18n/index';
import { absoluteUrl, localizePath, ROUTES, SITE_FILES } from './routes';

/** Lengths are user-perceived characters (see graphemeLength). */
export const SEO_LIMITS = {
  titleMin: 10,
  titleMax: 60,
  descriptionMax: 155,
  descriptionMin: 50,
} as const;

let graphemeSegmenter: Intl.Segmenter | undefined;

/** Extended grapheme clusters (Unicode UAX #29): what a reader sees as single characters. */
function graphemes(text: string): string[] {
  graphemeSegmenter ??= new Intl.Segmenter('en', { granularity: 'grapheme' });
  return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
}

/**
 * User-perceived character count. A Devanagari letter with its vowel sign counts once, so English
 * and Hindi copy are measured the same way.
 */
export function graphemeLength(text: string): number {
  return graphemes(text).length;
}

/** Code points: how XML-based formats such as OpenSearch count characters. */
export function codePointLength(text: string): number {
  return Array.from(text).length;
}

/**
 * Shortens text to at most `max` (graphemes by default, or another `measure`), ending with "…"
 * when anything was cut. It never splits a grapheme, so a Devanagari letter keeps its vowel sign.
 */
export function truncateGraphemes(
  text: string,
  max: number,
  measure: (text: string) => number = graphemeLength,
): string {
  if (measure(text) <= max) return text;
  let kept = '';
  for (const part of graphemes(text)) {
    if (measure(`${kept}${part}…`) > max) break;
    kept += part;
  }
  return `${kept.trimEnd()}…`;
}

/** Search engines and AI assistants that fetch pages for answers or user requests. */
export const SEARCH_AND_USER_AGENTS = [
  'Googlebot',
  'Bingbot',
  'Applebot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
] as const;

/** Crawlers that collect content for model training (can be blocked as a group in Settings). */
export const TRAINING_AGENTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
] as const;

export type CrawlerAgent =
  (typeof SEARCH_AND_USER_AGENTS)[number] | (typeof TRAINING_AGENTS)[number];

export const ALL_CRAWLER_AGENTS: readonly CrawlerAgent[] = [
  ...SEARCH_AND_USER_AGENTS,
  ...TRAINING_AGENTS,
];

export interface CrawlerPolicy {
  /** Agents that receive `Disallow: /`. Default: none (allow all). */
  readonly blockedAgents: readonly CrawlerAgent[];
}

export const DEFAULT_CRAWLER_POLICY: CrawlerPolicy = { blockedAgents: [] };

/**
 * robots.txt: public pages allowed; API and internal search disallowed; the admin path is never
 * listed (it is protected by authentication and `X-Robots-Tag: noindex` instead).
 */
export function buildRobotsTxt(siteUrl: string, policy: CrawlerPolicy): string {
  const searchPaths = LOCALES.map((locale) => localizePath(locale, ROUTES.search()));
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api',
    'Disallow: /v1/',
    ...searchPaths.map((path) => `Disallow: ${path}`),
    '',
  ];
  const blocked = [...new Set(policy.blockedAgents)].sort();
  for (const agent of blocked) {
    lines.push(`User-agent: ${agent}`, 'Disallow: /', '');
  }
  lines.push(`Sitemap: ${absoluteUrl(siteUrl, SITE_FILES.sitemap)}`, '');
  return lines.join('\n');
}

/**
 * Serializes JSON-LD for a `<script type="application/ld+json">` tag. `<`, `>`, `&` and the
 * JavaScript line separators are escaped so the payload can never close the script element.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export interface MetaProblem {
  readonly field: 'title' | 'description';
  readonly problem: 'too_long' | 'too_short' | 'empty';
}

/** Validates page title/description lengths (used by tests and the admin content editor). */
export function checkMetaLengths(title: string, description: string): MetaProblem[] {
  const problems: MetaProblem[] = [];
  const titleLength = graphemeLength(title.trim());
  const descriptionLength = graphemeLength(description.trim());
  if (titleLength === 0) problems.push({ field: 'title', problem: 'empty' });
  else if (titleLength > SEO_LIMITS.titleMax)
    problems.push({ field: 'title', problem: 'too_long' });
  else if (titleLength < SEO_LIMITS.titleMin)
    problems.push({ field: 'title', problem: 'too_short' });
  if (descriptionLength === 0) problems.push({ field: 'description', problem: 'empty' });
  else if (descriptionLength > SEO_LIMITS.descriptionMax)
    problems.push({ field: 'description', problem: 'too_long' });
  else if (descriptionLength < SEO_LIMITS.descriptionMin)
    problems.push({ field: 'description', problem: 'too_short' });
  return problems;
}
