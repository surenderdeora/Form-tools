/**
 * Bodies and responses of the root-level files in SITE_FILES (robots.txt, ads.txt, opensearch.xml,
 * llms.txt). Their route handlers are static and revalidated with the pages, so a change in
 * Settings shows up at once (ADR-0033).
 */
import { absoluteUrl, ROUTES, SEARCH_QUERY_PARAM } from '@formtools/shared/routes';
import { codePointLength, truncateGraphemes } from '@formtools/shared/seo';

const PLAIN_TEXT = 'text/plain; charset=utf-8';
export const OPENSEARCH_CONTENT_TYPE = 'application/opensearchdescription+xml; charset=utf-8';

/** OpenSearch 1.1: ShortName has 16 characters or fewer, Description 1024 or fewer. */
export const OPENSEARCH_LIMITS = { shortName: 16, description: 1024 } as const;

function textResponse(body: string, contentType: string, status: number): Response {
  return new Response(body, { status, headers: { 'content-type': contentType } });
}

/**
 * UTF-8 plain text: what crawlers and ad systems expect for robots.txt and ads.txt, and what
 * browsers display for llms.txt (Markdown served as text/markdown is often downloaded instead).
 */
export function plainTextResponse(body: string, status = 200): Response {
  return textResponse(body, PLAIN_TEXT, status);
}

export function openSearchResponse(body: string): Response {
  return textResponse(body, OPENSEARCH_CONTENT_TYPE, 200);
}

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export interface OpenSearchInput {
  readonly siteUrl: string;
  readonly siteName: string;
  readonly description: string;
  readonly iconUrl: string;
}

/** Lets browsers add the site search (`/search?q=…`) as a search engine. */
export function buildOpenSearchXml(input: OpenSearchInput): string {
  const searchUrl = absoluteUrl(input.siteUrl, ROUTES.search());
  const template = `${searchUrl}?${SEARCH_QUERY_PARAM}={searchTerms}`;
  const shortName = truncateGraphemes(input.siteName, OPENSEARCH_LIMITS.shortName, codePointLength);
  const description = truncateGraphemes(
    input.description,
    OPENSEARCH_LIMITS.description,
    codePointLength,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/" xmlns:moz="http://www.mozilla.org/2006/browser/search/">',
    `  <ShortName>${escapeXml(shortName)}</ShortName>`,
    `  <Description>${escapeXml(description)}</Description>`,
    '  <InputEncoding>UTF-8</InputEncoding>',
    `  <Image>${escapeXml(input.iconUrl)}</Image>`,
    `  <Url type="text/html" method="get" template="${escapeXml(template)}"/>`,
    `  <moz:SearchForm>${escapeXml(searchUrl)}</moz:SearchForm>`,
    '</OpenSearchDescription>',
    '',
  ].join('\n');
}

export interface LlmsLink {
  readonly title: string;
  readonly url: string;
  readonly note?: string;
}

export interface LlmsSection {
  readonly title: string;
  readonly links: readonly LlmsLink[];
}

export interface LlmsTxtInput {
  readonly siteName: string;
  readonly summary: string;
  readonly details: readonly string[];
  readonly sections: readonly LlmsSection[];
}

/** One line of Markdown text: whitespace collapsed. */
function line(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

function linkText(text: string): string {
  return line(text).replace(/[[\]]/gu, (bracket) => `\\${bracket}`);
}

/**
 * llms.txt (llmstxt.org): the site name, a one-line summary, short notes and lists of the
 * indexable pages. Optional and read by some AI tools; Google Search ignores it (AGENTS.md §8).
 */
export function buildLlmsTxt(input: LlmsTxtInput): string {
  const lines = [`# ${line(input.siteName)}`, '', `> ${line(input.summary)}`, ''];
  for (const detail of input.details) lines.push(line(detail), '');
  for (const section of input.sections) {
    if (section.links.length === 0) continue;
    lines.push(`## ${line(section.title)}`, '');
    for (const link of section.links) {
      const note = link.note === undefined ? '' : `: ${line(link.note)}`;
      lines.push(`- [${linkText(link.title)}](${link.url})${note}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
