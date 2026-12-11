import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, type Locale } from '@formtools/shared/i18n';
import { formatNumber } from '@formtools/shared/i18n/format';
import { toolPageContentSchema } from '@formtools/shared/schemas/content';
import { resolveToolPage, SIZE_PRESET_PAGES } from '@formtools/shared/tools';
import { workspaceText } from '@/lib/tool/page-text';
import { contentSlugs, toolPageContent, type ToolPageContent } from './index';

vi.mock('next-intl/server', () => import('@/test/intl'));

async function allContent(locale: Locale): Promise<Map<string, ToolPageContent>> {
  const { messages } = await workspaceText(locale);
  const pages = new Map<string, ToolPageContent>();
  for (const slug of contentSlugs(locale)) {
    const content = toolPageContent(locale, slug, {
      settings: messages.settings,
      calculator: messages.calculator,
      presets: messages.presets,
    });
    if (content !== null) pages.set(slug, content);
  }
  return pages;
}

/** Every text a page prints. */
function texts(content: ToolPageContent): string[] {
  return [
    content.h1,
    content.title,
    content.description,
    content.answer,
    ...(content.intro === undefined ? [] : [content.intro]),
    ...content.howTo,
    ...content.whyFail.flatMap((item) => [item.problem, item.fix]),
    ...content.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ...content.sources.map((source) => source.label),
  ];
}

describe('tool page copy (ADR-0064, CONTENT_GUIDE.md)', () => {
  it('exists for the same pages in every locale, and each page is a tool or a size preset', () => {
    const english = contentSlugs(DEFAULT_LOCALE).sort();
    expect(english.length).toBeGreaterThan(0);
    for (const locale of LOCALES) {
      expect(contentSlugs(locale).sort(), locale).toEqual(english);
    }
    for (const slug of english) expect(resolveToolPage(slug), slug).not.toBeNull();
  });

  it('exists for every size preset page, so no preset link leads to a 404', () => {
    const slugs = new Set(contentSlugs(DEFAULT_LOCALE));
    for (const page of SIZE_PRESET_PAGES) expect(slugs.has(page.slug), page.slug).toBe(true);
  });

  it('fits the content schema: search limits, 3–5 steps, 3–8 failures, 5–8 questions', async () => {
    for (const locale of LOCALES) {
      for (const [slug, content] of await allContent(locale)) {
        const parsed = toolPageContentSchema.safeParse(content);
        expect(parsed.error?.issues ?? [], `${locale} ${slug}`).toEqual([]);
      }
    }
  });

  it('gives every page its own title, description, heading, answer and questions', async () => {
    for (const locale of LOCALES) {
      const pages = [...(await allContent(locale)).values()];
      for (const field of ['title', 'description', 'h1', 'answer'] as const) {
        const values = pages.map((page) => page[field]);
        expect(new Set(values).size, `${locale} ${field}`).toBe(values.length);
      }
      for (const page of pages) {
        const questions = page.faqs.map((faq) => faq.question);
        expect(new Set(questions).size, `${locale} ${page.h1}`).toBe(questions.length);
        const steps = new Set(page.howTo);
        expect(steps.size, `${locale} ${page.h1}`).toBe(page.howTo.length);
      }
    }
  });

  it('never prints placeholders or stray spacing, and ends sentences in the locale’s way', async () => {
    const placeholder = /undefined|null|NaN|\[object|\$\{|\{\w+\}/u;
    for (const locale of LOCALES) {
      for (const [slug, content] of await allContent(locale)) {
        for (const text of texts(content)) {
          const where = `${locale} ${slug}: ${text}`;
          expect(placeholder.test(text), where).toBe(false);
          expect(text, where).toBe(text.trim());
          expect(/ {2}|\s[.,;:!?।](?:\s|$)/u.test(text), where).toBe(false);
        }
        const sentences = [content.answer, ...content.howTo, ...content.faqs.map((f) => f.answer)];
        for (const sentence of sentences) {
          expect(/[.?!।)]$/u.test(sentence), `${locale} ${slug}: ${sentence}`).toBe(true);
        }
        if (locale === 'hi') {
          // Hindi copy is written in Devanagari, keeping only terms such as KB, PDF or JPG.
          for (const text of texts(content)) {
            expect(/[ऀ-ॿ]/u.test(text), `${slug}: ${text}`).toBe(true);
          }
        }
      }
    }
  });

  it('groups the digits of long numbers as the tool and the spec table do', async () => {
    for (const locale of LOCALES) {
      const intlLocale = LOCALE_META[locale].intlLocale;
      for (const [slug, content] of await allContent(locale)) {
        for (const text of texts(content)) {
          for (const [written] of text.matchAll(/\d+(?:,\d+)+/gu)) {
            const value = Number(written.replaceAll(',', ''));
            expect(formatNumber(value, intlLocale), `${locale} ${slug}: ${text}`).toBe(written);
          }
        }
      }
    }
  });

  it('cites sources with a real https address and the day they were checked', async () => {
    for (const locale of LOCALES) {
      for (const [slug, content] of await allContent(locale)) {
        for (const source of content.sources) {
          expect(source.url, `${locale} ${slug}`).toMatch(/^https:\/\//u);
          expect(source.verifiedOn, `${locale} ${slug}`).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
        }
      }
    }
  });
});
