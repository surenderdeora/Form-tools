import type { Page } from '@playwright/test';
import { formatDisplayDay } from '@formtools/shared/dates';
import { E2E_BASE_URL } from './support/constants';
import { expect, test } from './support/fixtures';
import { nodeOfType, structuredData, type JsonLdNode } from './support/structured-data';

/**
 * Structured data (AGENTS.md §8, §18): every node describes what the page shows. Each page's
 * JSON-LD is read from its server HTML, as crawlers read it, and compared with what the browser
 * shows: the tool's name in the breadcrumbs, the answer under the H1, the questions, the guide's
 * heading, opening answer and review day.
 */

const BREADCRUMB = { en: 'Breadcrumb', hi: 'पेज का रास्ता' } as const;
const QUESTIONS = { en: 'Questions people ask', hi: 'लोग अक्सर पूछते हैं' } as const;
const REVIEWED = { en: 'Last reviewed', hi: 'आख़िरी बार जाँचा गया:' } as const;

async function nodesOf(page: Page, path: string): Promise<JsonLdNode[]> {
  const response = await page.request.get(path);
  expect(response.status()).toBe(200);
  return structuredData(await response.text());
}

/** A node's reference to another node, by `@id`. */
function idOf(value: unknown): unknown {
  return typeof value === 'object' && value !== null && '@id' in value ? value['@id'] : undefined;
}

const TOOL_PAGES = [
  { path: '/compress-pdf', locale: 'en', category: 'UtilitiesApplication' },
  { path: '/hi/resize-image-to-20kb', locale: 'hi', category: 'MultimediaApplication' },
] as const;

for (const { path, locale, category } of TOOL_PAGES) {
  test(`${path} describes its free tool and its questions as the page shows them`, async ({
    page,
    browserErrors,
  }) => {
    const nodes = await nodesOf(page, path);
    expect(nodes.map((node) => node['@type']).sort()).toEqual([
      'BreadcrumbList',
      'FAQPage',
      'Organization',
      'WebApplication',
    ]);
    const app = nodeOfType(nodes, 'WebApplication');
    expect(app).toMatchObject({
      url: `${E2E_BASE_URL}${path}`,
      applicationCategory: category,
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0' },
      inLanguage: locale,
    });
    expect(app).not.toHaveProperty('aggregateRating');
    expect(app).not.toHaveProperty('review');
    expect(idOf(app.publisher)).toBe(nodeOfType(nodes, 'Organization')['@id']);

    await page.goto(path);
    const crumbs = page.getByRole('navigation', { name: BREADCRUMB[locale] });
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText(String(app.name));
    await expect(page.locator('h1 + p')).toHaveText(String(app.description));
    const faq = nodeOfType(nodes, 'FAQPage');
    const questions = (faq.mainEntity as readonly JsonLdNode[]).map((item) => item.name);
    expect(questions.length).toBeGreaterThanOrEqual(5);
    const shown = page.getByRole('region', { name: QUESTIONS[locale], exact: true });
    await expect(shown.locator('summary')).toHaveText(questions.map(String));
    expect(browserErrors).toEqual([]);
  });
}

const GUIDE_PAGES = [
  { path: '/guides/kb-pixels-and-dpi', locale: 'en' },
  { path: '/hi/guides/scan-signature-with-phone', locale: 'hi' },
] as const;

for (const { path, locale } of GUIDE_PAGES) {
  test(`${path} is an article with the heading, answer and review day the page shows`, async ({
    page,
    browserErrors,
  }) => {
    const nodes = await nodesOf(page, path);
    expect(nodes.map((node) => node['@type']).sort()).toEqual([
      'Article',
      'BreadcrumbList',
      'Organization',
    ]);
    const article = nodeOfType(nodes, 'Article');
    const organization = nodeOfType(nodes, 'Organization')['@id'];
    expect(article).toMatchObject({ url: `${E2E_BASE_URL}${path}`, inLanguage: locale });
    expect(idOf(article.author)).toBe(organization);
    expect(idOf(article.publisher)).toBe(organization);

    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(String(article.headline));
    await expect(page.locator('article p').first()).toHaveText(String(article.description));
    const day = formatDisplayDay(String(article.dateModified), locale);
    expect(day).not.toBeNull();
    await expect(page.locator('main footer')).toContainText(`${REVIEWED[locale]} ${String(day)}`);
    expect(browserErrors).toEqual([]);
  });
}
