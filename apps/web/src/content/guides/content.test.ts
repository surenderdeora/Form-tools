import type { Nodes } from 'mdast';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { formatNumber } from '@formtools/shared/i18n/format';
import { OFFICIAL_SOURCES } from '@formtools/shared/official-sources';
import { HUBS, LEGAL_PAGES, ROUTES, type AppPath } from '@formtools/shared/routes';
import { guideSchema } from '@formtools/shared/schemas/content';
import { isToolVisible, resolveToolPage, visibilityOf } from '@formtools/shared/tools';
import { toPixels } from '@formtools/shared/units';
import { contentSlugs, toolPageContent } from '@/content/tools';
import {
  markdownProblems,
  plainText,
  readMarkdown,
  siteLinksOf,
  type MarkdownDocument,
} from '@/lib/markdown';
import { workspaceText } from '@/lib/tool/page-text';
import {
  GUIDE_PAGE_IDS,
  GUIDE_SLUGS,
  GUIDES,
  guideContent,
  toolsOfGuide,
  type GuideContent,
  type GuideSlug,
} from './index';

vi.mock('next-intl/server', () => import('@/test/intl'));

interface Read {
  readonly content: GuideContent;
  readonly document: MarkdownDocument;
}

async function guidesIn(locale: Locale): Promise<Map<GuideSlug, Read>> {
  const { messages } = await workspaceText(locale);
  const guides = new Map<GuideSlug, Read>();
  for (const slug of GUIDE_SLUGS) {
    const content = guideContent(locale, slug, { settings: messages.settings });
    if (content !== null)
      guides.set(slug, { content, document: readMarkdown(content.bodyMarkdown) });
  }
  return guides;
}

function eachNode(node: Nodes, visit: (node: Nodes) => void): void {
  visit(node);
  if ('children' in node) for (const child of node.children) eachNode(child, visit);
}

/** The text of every paragraph, heading and table cell, one entry each. */
function blocksOf(document: MarkdownDocument): { type: Nodes['type']; text: string }[] {
  const blocks: { type: Nodes['type']; text: string }[] = [];
  eachNode(document.root, (node) => {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'tableCell') {
      blocks.push({ type: node.type, text: plainText(node) });
    }
  });
  return blocks;
}

function headingIds(document: MarkdownDocument): string[] {
  return [...document.ids.values()];
}

/** Pages a guide may link to that exist in every locale whatever is published. */
function staticPage(path: AppPath): boolean {
  return (
    path === ROUTES.home() ||
    path === ROUTES.guides() ||
    HUBS.some((hub) => ROUTES.hub(hub) === path) ||
    LEGAL_PAGES.some((page) => ROUTES.legal(page) === path)
  );
}

describe('guides (AGENTS.md §5, CONTENT_GUIDE.md)', () => {
  it('are at most six, each written in every locale', async () => {
    expect(GUIDES.length).toBeGreaterThan(0);
    expect(GUIDES.length).toBeLessThanOrEqual(6);
    expect(new Set(GUIDE_SLUGS).size).toBe(GUIDES.length);
    for (const locale of LOCALES) {
      expect([...(await guidesIn(locale)).keys()], locale).toEqual(GUIDE_SLUGS);
    }
  });

  it('fit the guide schema: search limits, the length of the text, cited sources', async () => {
    for (const locale of LOCALES) {
      for (const [slug, { content }] of await guidesIn(locale)) {
        const parsed = guideSchema.safeParse({ slug, ...content });
        expect(parsed.error?.issues ?? [], `${locale} ${slug}`).toEqual([]);
      }
    }
  });

  it('were last reviewed on the same day in every locale, as the sitemap dates them', async () => {
    const english = await guidesIn(DEFAULT_LOCALE);
    for (const locale of LOCALES) {
      for (const [slug, { content }] of await guidesIn(locale)) {
        expect(content.lastReviewed, `${locale} ${slug}`).toBe(
          english.get(slug)?.content.lastReviewed,
        );
      }
    }
  });

  it('each have their own title, description and heading, apart from every tool page', async () => {
    for (const locale of LOCALES) {
      const { messages } = await workspaceText(locale);
      const tools = contentSlugs(locale).flatMap((slug) => {
        const page = toolPageContent(locale, slug, {
          settings: messages.settings,
          calculator: messages.calculator,
          presets: messages.presets,
        });
        return page === null ? [] : [page];
      });
      const guides = [...(await guidesIn(locale)).values()].map(({ content }) => content);
      for (const field of ['title', 'description', 'h1'] as const) {
        const values = guides.map((guide) => guide[field]);
        expect(new Set(values).size, `${locale} ${field}`).toBe(values.length);
        const taken = new Set(tools.map((tool) => tool[field]));
        for (const value of values) expect(taken.has(value), `${locale} ${value}`).toBe(false);
      }
    }
  });

  it('are Markdown the page draws whole, answering first', async () => {
    for (const locale of LOCALES) {
      for (const [slug, { document }] of await guidesIn(locale)) {
        expect(markdownProblems(document), `${locale} ${slug}`).toEqual([]);
        expect(document.root.children[0]?.type, `${locale} ${slug}`).toBe('paragraph');
        expect(document.outline.length, `${locale} ${slug}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('give every heading a written id, the same in every locale, apart from the page’s own', async () => {
    const english = await guidesIn(DEFAULT_LOCALE);
    for (const locale of LOCALES) {
      for (const [slug, { content, document }] of await guidesIn(locale)) {
        const headings = content.bodyMarkdown.split('\n').filter((line) => /^#{2,6} /u.test(line));
        for (const line of headings) {
          expect(line, `${locale} ${slug}`).toMatch(/ \{#[a-z0-9]+(?:-[a-z0-9]+)*\}$/u);
        }
        const ids = headingIds(document);
        const englishDocument = english.get(slug)?.document;
        expect(ids, `${locale} ${slug}`).toEqual(
          englishDocument === undefined ? [] : headingIds(englishDocument),
        );
        for (const id of GUIDE_PAGE_IDS) expect(ids, `${locale} ${slug}`).not.toContain(id);
      }
    }
  });

  it('link only to pages that exist in every locale and never hide, and to their headings', async () => {
    const english = await guidesIn(DEFAULT_LOCALE);
    const nothingPublished = visibilityOf([]);
    for (const locale of LOCALES) {
      for (const [slug, { document }] of await guidesIn(locale)) {
        for (const link of siteLinksOf(document)) {
          const where = `${locale} ${slug}: ${link.path}${link.hash}`;
          const guide = GUIDE_SLUGS.find((other) => ROUTES.guide(other) === link.path);
          if (guide !== undefined) {
            expect(guide, where).not.toBe(slug);
            const target = english.get(guide)?.document;
            const ids = target === undefined ? [] : headingIds(target);
            if (link.hash !== '') expect(ids, where).toContain(link.hash.slice(1));
            continue;
          }
          expect(link.hash, where).toBe('');
          if (staticPage(link.path)) continue;
          const page = resolveToolPage(link.path.slice(1));
          expect(page, where).not.toBeNull();
          if (page === null) continue;
          expect(isToolVisible(page.tool, nothingPublished), where).toBe(true);
          for (const other of LOCALES) {
            expect(contentSlugs(other), `${where} (${other})`).toContain(link.path.slice(1));
          }
        }
      }
    }
  });

  it('link in their text to every tool their cards list', async () => {
    for (const locale of LOCALES) {
      for (const [slug, { document }] of await guidesIn(locale)) {
        const linked = new Set(siteLinksOf(document).map((link) => link.path));
        for (const tool of toolsOfGuide(slug)) {
          expect(linked.has(ROUTES.tool(tool)), `${locale} ${slug}: ${tool}`).toBe(true);
        }
      }
    }
  });

  it('never print placeholders or stray spacing, and Hindi guides are written in Devanagari', async () => {
    const placeholder = /undefined|\bnull\b|NaN|\[object|\$\{|\{#?[\w-]+\}/u;
    for (const locale of LOCALES) {
      for (const [slug, { content, document }] of await guidesIn(locale)) {
        const texts = [
          { type: 'meta', text: content.title },
          { type: 'meta', text: content.description },
          { type: 'meta', text: content.h1 },
          ...blocksOf(document),
        ];
        for (const { type, text } of texts) {
          const where = `${locale} ${slug}: ${text}`;
          expect(placeholder.test(text), where).toBe(false);
          expect(text, where).toBe(text.trim());
          expect(/ {2}|\s[.,;:!?।](?:\s|$)/u.test(text), where).toBe(false);
          if (locale === 'hi' && type !== 'tableCell') {
            // Hindi copy is written in Devanagari, keeping only terms such as KB, PDF or JPG.
            expect(/[ऀ-ॿ]/u.test(text), where).toBe(true);
          }
        }
      }
    }
  });

  it('group the digits of long numbers as the tools do', async () => {
    for (const locale of LOCALES) {
      const intlLocale = LOCALE_META[locale].intlLocale;
      for (const [slug, { content }] of await guidesIn(locale)) {
        for (const [written] of content.bodyMarkdown.matchAll(/\d+(?:,\d+)+/gu)) {
          const value = Number(written.replaceAll(',', ''));
          expect(formatNumber(value, intlLocale), `${locale} ${slug}`).toBe(written);
        }
      }
    }
  });

  it('cite official sources on the day they were read', async () => {
    const official: readonly { url: string; checkedOn: string }[] = Object.values(OFFICIAL_SOURCES);
    for (const locale of LOCALES) {
      for (const [slug, { content }] of await guidesIn(locale)) {
        expect(content.sources.length, `${locale} ${slug}`).toBeGreaterThan(0);
        for (const source of content.sources) {
          const cited = official.find((candidate) => candidate.url === source.url);
          expect(cited?.checkedOn, `${locale} ${slug}`).toBe(source.verifiedOn);
        }
      }
    }
  });

  it('turn centimetres and inches into the pixels the tools make', async () => {
    const units: Readonly<Record<string, 'cm' | 'in'>> = { cm: 'cm', inches: 'in', इंच: 'in' };
    for (const locale of LOCALES) {
      const guide = (await guidesIn(locale)).get('kb-pixels-and-dpi');
      const table = guide?.document.root.children.find((node) => node.type === 'table');
      const rows = table?.type === 'table' ? table.children.slice(1) : [];
      expect(rows.length, locale).toBeGreaterThan(0);
      for (const row of rows) {
        const [size = '', dpi = '', pixels = ''] = row.children.map((cell) => plainText(cell));
        const printed = /^(\d+(?:\.\d+)?) × (\d+(?:\.\d+)?) (\S+)$/u.exec(size);
        const unit = units[printed?.[3] ?? ''];
        expect(unit, `${locale}: ${size}`).toBeDefined();
        if (printed === null || unit === undefined) continue;
        const expected = [printed[1], printed[2]]
          .map((value) => String(toPixels(Number(value), unit, Number(dpi))))
          .join(' × ');
        expect(pixels, `${locale}: ${size} at ${dpi} DPI`).toBe(expected);
      }
    }
  });
});
