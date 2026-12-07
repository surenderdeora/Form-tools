import type { Locator, Page } from '@playwright/test';
import { STORAGE_KEYS } from '../src/lib/storage-keys';
import { expect, test } from './support/fixtures';

/** Window property where the init script below records every value html[data-theme] takes. */
const THEME_HISTORY = '__themeHistory';

const HUBS = [
  { path: '/image-tools', heading: 'Image tools' },
  { path: '/pdf-tools', heading: 'PDF tools' },
  { path: '/calculators', heading: 'Calculators' },
  { path: '/exams', heading: 'Exam form tools' },
] as const;

test.describe('home page', () => {
  // Next.js writes the root URL without its trailing slash; both forms are the same URL.
  for (const { path, lang, canonical } of [
    { path: '/', lang: 'en', canonical: 'http://localhost:3000' },
    { path: '/hi', lang: 'hi', canonical: 'http://localhost:3000/hi' },
  ] as const) {
    test(`${path} is server-rendered in its language with canonical and hreflang`, async ({
      request,
    }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(`<html lang="${lang}"`);
      expect(html).toContain('data-page-type="home"');
      expect(html).toContain(`<link rel="canonical" href="${canonical}"/>`);
      expect(html).toContain('hrefLang="x-default"');
      expect(html).toContain('"@type":"WebSite"');
    });
  }

  test('lists tools and works without errors after hydration', async ({ page, browserErrors }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(browserErrors).toEqual([]);
  });
});

test.describe('hubs', () => {
  for (const { path, heading } of HUBS) {
    test(`${path} lists its tools with a breadcrumb`, async ({ page, browserErrors }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(page.locator('[data-page-type="hub"]')).toHaveCount(1);
      const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
      await expect(breadcrumb.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
      await expect(
        page.getByRole('region', { name: 'Tools' }).getByRole('link').first(),
      ).toBeVisible();
      expect(browserErrors).toEqual([]);
    });
  }

  test('Hindi hubs keep the /hi prefix in their links', async ({ page }) => {
    await page.goto('/hi/pdf-tools');
    const firstTool = page.getByRole('region').first().getByRole('link').first();
    await expect(firstTool).toHaveAttribute('href', /^\/hi\//);
  });
});

/** The other-language link: in the header on wider screens, in the menu sheet on phones. */
async function hindiLink(page: Page): Promise<Locator> {
  const inHeader = page.getByRole('banner').getByRole('link', { name: 'हिन्दी' });
  if (await inHeader.isVisible()) return inHeader;
  await page.getByRole('banner').getByRole('button', { name: 'Open menu' }).click();
  return page.getByRole('dialog').getByRole('link', { name: 'हिन्दी' });
}

test.describe('language switcher', () => {
  test('leads to the same page in the other language', async ({ page }) => {
    await page.goto('/image-tools');
    await page.waitForLoadState('networkidle');
    const hindi = await hindiLink(page);
    await expect(hindi).toHaveAttribute('href', '/hi/image-tools');
    await hindi.click();
    await expect(page).toHaveURL(/\/hi\/image-tools$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  });

  test('never redirects by browser language', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'hi-IN' });
    const page = await context.newPage();
    const response = await page.goto('/pdf-tools');
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe('/pdf-tools');
    await context.close();
  });
});

test.describe('theme', () => {
  for (const { stored, system, toggleLabel } of [
    { stored: 'dark', system: 'light', toggleLabel: 'Theme: Dark' },
    { stored: 'light', system: 'dark', toggleLabel: 'Theme: Light' },
  ] as const) {
    test(`a stored ${stored} choice holds from the first paint through hydration (system ${system})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ colorScheme: system });
      const page = await context.newPage();
      await page.addInitScript(
        ([key, value, historyKey]) => {
          localStorage.setItem(key, value);
          const history: (string | null)[] = [];
          Reflect.set(window, historyKey, history);
          // <html> does not exist yet when init scripts run, so the whole document is observed.
          new MutationObserver((records) => {
            for (const record of records) {
              if (record.target === document.documentElement) {
                history.push(document.documentElement.getAttribute('data-theme'));
              }
            }
          }).observe(document, {
            subtree: true,
            attributes: true,
            attributeFilter: ['data-theme'],
          });
        },
        [STORAGE_KEYS.theme, stored, THEME_HISTORY] as const,
      );
      await page.goto('/image-tools');
      // The toggle shows the server snapshot ("System") until hydration has committed and it
      // re-renders with the stored choice; only then is the history complete. The header copy
      // is hidden on phones, hence includeHidden.
      await expect(
        page.getByRole('button', { name: toggleLabel, includeHidden: true }).first(),
      ).toBeAttached();
      const history = await page.evaluate((key) => {
        const value: unknown = Reflect.get(window, key);
        return Array.isArray(value) ? value.map(String) : null;
      }, THEME_HISTORY);
      // Any other value, even for one frame, starts every colour transition on the page.
      expect(history).not.toBeNull();
      expect(new Set(history)).toEqual(new Set([stored]));
      await context.close();
    });
  }
});
