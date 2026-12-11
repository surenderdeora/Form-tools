/**
 * Guides are written in Markdown (AGENTS.md §5, §12): CommonMark with GFM tables, read into a
 * syntax tree that `components/markdown.tsx` draws from an allowlist of elements. No HTML in the
 * text can reach a page: raw HTML, images and footnotes have no element to become, and a link
 * becomes one only to a site path (which takes the page's locale), a heading of the same page,
 * or an https page (AGENTS.md §14).
 */
import type { Heading, Nodes, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import { SLUG_PATTERN, type AppPath } from '@formtools/shared/routes';

/** The node types the page draws; any other is left out (and is a problem in `markdownProblems`). */
export const MARKDOWN_NODE_TYPES = [
  'root',
  'paragraph',
  'heading',
  'text',
  'emphasis',
  'strong',
  'inlineCode',
  'break',
  'list',
  'listItem',
  'link',
  'blockquote',
  'thematicBreak',
  'table',
  'tableRow',
  'tableCell',
] as const satisfies readonly Nodes['type'][];
export type MarkdownNodeType = (typeof MARKDOWN_NODE_TYPES)[number];

/** Heading levels a guide's text may use: its H1 is the page's own. */
export const MARKDOWN_HEADING_DEPTHS = { min: 2, max: 4 } as const;

export type MarkdownLink =
  /** A page of the site, by its locale-neutral path, and an optional heading on it. */
  | { readonly kind: 'site'; readonly path: AppPath; readonly hash: string }
  /** A heading of the same page. */
  | { readonly kind: 'anchor'; readonly hash: string }
  | { readonly kind: 'external'; readonly url: string }
  /** Anything else: the link's text is shown without a link. */
  | { readonly kind: 'none' };

function isSlugPath(path: string): path is AppPath {
  return (
    path === '/' ||
    path
      .slice(1)
      .split('/')
      .every((segment) => SLUG_PATTERN.test(segment))
  );
}

function isHash(value: string): boolean {
  return value.startsWith('#') && SLUG_PATTERN.test(value.slice(1));
}

/** What a link's address becomes on the page. */
export function classifyLink(url: string): MarkdownLink {
  if (url.startsWith('#')) return isHash(url) ? { kind: 'anchor', hash: url } : { kind: 'none' };
  if (url.startsWith('/')) {
    const hashAt = url.indexOf('#');
    const path = hashAt === -1 ? url : url.slice(0, hashAt);
    const hash = hashAt === -1 ? '' : url.slice(hashAt);
    if (isSlugPath(path) && (hash === '' || isHash(hash))) return { kind: 'site', path, hash };
    return { kind: 'none' };
  }
  if (!URL.canParse(url)) return { kind: 'none' };
  const parsed = new URL(url);
  return parsed.protocol === 'https:' && parsed.username === '' && parsed.password === ''
    ? { kind: 'external', url: parsed.href }
    : { kind: 'none' };
}

export interface MarkdownHeading {
  readonly id: string;
  readonly text: string;
}

export interface MarkdownDocument {
  readonly root: Root;
  /** The id of each top-level heading, the target of the table of contents and of `#` links. */
  readonly ids: ReadonlyMap<Heading, string>;
  /** The level-2 headings in order, as the table of contents lists them. */
  readonly outline: readonly MarkdownHeading[];
}

/** The text of a node without its formatting. */
export function plainText(node: Nodes): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.type === 'break') return ' ';
  return 'children' in node ? node.children.map((child) => plainText(child)).join('') : '';
}

const HEADING_ID = /\s*\{#([a-z0-9]+(?:-[a-z0-9]+)*)\}$/;

/** Removes a trailing `{#id}` from a heading and returns the id, or null when it has none. */
function takeHeadingId(heading: Heading): string | null {
  const last = heading.children.at(-1);
  if (last?.type !== 'text') return null;
  const match = HEADING_ID.exec(last.value);
  if (match?.[1] === undefined) return null;
  last.value = last.value.slice(0, match.index);
  return match[1];
}

/**
 * Reads a guide's Markdown. A top-level heading takes the id written after it (`## Sizes {#sizes}`,
 * the same in every locale, so links between translations keep working), or `section-{n}`.
 */
export function readMarkdown(source: string): MarkdownDocument {
  const root = fromMarkdown(source, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  const ids = new Map<Heading, string>();
  const outline: MarkdownHeading[] = [];
  for (const node of root.children) {
    if (node.type !== 'heading') continue;
    const id = takeHeadingId(node) ?? `section-${String(ids.size + 1)}`;
    ids.set(node, id);
    if (node.depth === MARKDOWN_HEADING_DEPTHS.min) outline.push({ id, text: plainText(node) });
  }
  return { root, ids, outline };
}

function isAllowed(type: Nodes['type']): type is MarkdownNodeType {
  return MARKDOWN_NODE_TYPES.some((allowed) => allowed === type);
}

function eachNode(node: Nodes, visit: (node: Nodes) => void): void {
  visit(node);
  if ('children' in node) for (const child of node.children) eachNode(child, visit);
}

/**
 * What would be lost or wrong on the page: a node it does not draw, a heading outside H2–H4 or
 * deeper than the one before it allows, a link that cannot be followed, a link to a heading that
 * does not exist, or two headings with one id. Empty for a guide that is ready to publish.
 */
export function markdownProblems(document: MarkdownDocument): string[] {
  const problems: string[] = [];
  const ids = [...document.ids.values()];
  for (const id of new Set(ids)) {
    if (ids.indexOf(id) !== ids.lastIndexOf(id)) problems.push(`heading id #${id} is used twice`);
  }
  let depth: number = MARKDOWN_HEADING_DEPTHS.min - 1;
  eachNode(document.root, (node) => {
    if (!isAllowed(node.type)) {
      problems.push(`${node.type} is not shown on the page`);
      return;
    }
    if (node.type === 'heading') {
      if (node.depth < MARKDOWN_HEADING_DEPTHS.min || node.depth > MARKDOWN_HEADING_DEPTHS.max) {
        problems.push(`heading level ${String(node.depth)} in “${plainText(node)}”`);
      } else if (node.depth > depth + 1) {
        problems.push(`heading “${plainText(node)}” skips a level`);
      }
      depth = node.depth;
    }
    if (node.type === 'link') {
      const link = classifyLink(node.url);
      if (link.kind === 'none') problems.push(`link to ${node.url} cannot be followed`);
      if (link.kind === 'anchor' && !ids.includes(link.hash.slice(1))) {
        problems.push(`link to ${node.url} has no heading`);
      }
    }
  });
  return problems;
}

export type SiteLink = Extract<MarkdownLink, { readonly kind: 'site' }>;

/**
 * Every link to a page of the site, in the order of the text, for checking that each page (and
 * each heading a link names on it) exists.
 */
export function siteLinksOf(document: MarkdownDocument): SiteLink[] {
  const links: SiteLink[] = [];
  eachNode(document.root, (node) => {
    if (node.type !== 'link') return;
    const link = classifyLink(node.url);
    if (link.kind === 'site') links.push(link);
  });
  return links;
}
