import { expect, test } from './support/fixtures';

/** Guides (AGENTS.md §5, §8): server HTML people and crawlers can read without JavaScript. */
const GUIDES = [
  {
    path: '/guides/why-form-uploads-get-rejected',
    lang: 'en',
    heading: 'Why online form uploads get rejected, and how to fix each one',
    answer: 'Online forms check five things in an upload',
  },
  {
    path: '/hi/guides/scan-signature-with-phone',
    lang: 'hi',
    heading: 'ऑनलाइन फ़ॉर्म के लिए फ़ोन से सिग्नेचर कैसे स्कैन करें',
    answer: 'इसके लिए स्कैनर की ज़रूरत नहीं है।',
  },
] as const;

test.describe('guides', () => {
  for (const { path, lang, heading, answer } of GUIDES) {
    test(`${path} is indexable server HTML that answers first`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(`<html lang="${lang}"`);
      expect(html).toContain('data-page-type="guide"');
      expect(html).toContain(heading);
      expect(html).toContain(answer);
      expect(html).toContain(`<link rel="canonical" href="http://localhost:3000${path}"/>`);
      expect(html).not.toContain('noindex');
      expect(html).toContain('"@type":"BreadcrumbList"');
      // The official source the guide quotes, with the day it was read.
      expect(html).toContain('href="https://www.ibps.in/');
    });
  }

  test('the guides page lists every guide in its language', async ({ page, browserErrors }) => {
    await page.goto('/hi/guides');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('ऑनलाइन फ़ॉर्म में अपलोड की गाइड');
    const cards = page.getByRole('main').getByRole('link');
    await expect(cards.filter({ hasText: 'KB, पिक्सेल और DPI' })).toHaveAttribute(
      'href',
      '/hi/guides/kb-pixels-and-dpi',
    );
    await expect(page.getByRole('main').locator('a[href^="/hi/guides/"]')).toHaveCount(5);
    expect(browserErrors).toEqual([]);
  });

  test('the contents lead to each section, and the text links to tools', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/guides/kb-pixels-and-dpi');
    await page.waitForLoadState('networkidle');
    const contents = page.getByRole('navigation', { name: 'On this page' });
    await contents.getByRole('link', { name: 'From cm or mm to pixels' }).click();
    await expect(page).toHaveURL(/\/guides\/kb-pixels-and-dpi#cm-to-pixels$/u);
    await expect(
      page.getByRole('heading', { level: 2, name: 'From cm or mm to pixels' }),
    ).toBeInViewport();
    // The cm table is a real table with column headers.
    await expect(page.getByRole('columnheader', { name: 'Printed size' })).toBeVisible();
    await page.getByRole('article').getByRole('link', { name: 'change image DPI' }).click();
    await expect(page).toHaveURL(/\/change-image-dpi$/u);
    expect(browserErrors).toEqual([]);
  });

  test('links keep the language and reach headings of other guides', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/hi/guides/passport-size-photo-at-home');
    const article = page.getByRole('article');
    await expect(article.getByRole('link', { name: 'फ़ोटो रिसाइज़र' }).first()).toHaveAttribute(
      'href',
      '/hi/photo-resizer',
    );
    await article.getByRole('link', { name: 'KB, पिक्सेल और DPI की आसान जानकारी' }).click();
    await expect(page).toHaveURL(/\/hi\/guides\/kb-pixels-and-dpi#cm-to-pixels$/u);
    await expect(
      page.getByRole('heading', { level: 2, name: 'cm या mm से पिक्सेल' }),
    ).toBeInViewport();
    expect(browserErrors).toEqual([]);
  });

  test('sources open in a new tab and say so', async ({ page }) => {
    await page.goto('/guides/reduce-pdf-size-for-upload');
    const review = page.locator('main footer');
    const source = review.locator('a[href^="https://www.ibps.in/"]');
    await expect(review).toContainText('Last reviewed');
    await expect(source).toHaveAttribute('target', '_blank');
    await expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(source).toContainText('(opens in a new tab)');
  });

  test('a tool page lists the guides that explain it', async ({ page }) => {
    await page.goto('/signature-resizer');
    const guides = page.getByRole('region', { name: 'Guides', exact: true });
    await expect(
      guides.getByRole('link', { name: /How to scan your signature with a phone/u }),
    ).toHaveAttribute('href', '/guides/scan-signature-with-phone');
  });

  test('the footer links to the guides in the page’s language', async ({ page }) => {
    await page.goto('/hi');
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'गाइड', exact: true }),
    ).toHaveAttribute('href', '/hi/guides');
  });

  for (const path of ['/guides/no-such-guide', '/hi/guides/no-such-guide']) {
    test(`${path} answers 404`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(404);
      expect(await response.text()).toContain('noindex');
    });
  }
});
