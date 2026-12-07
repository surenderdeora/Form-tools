import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { STORAGE_KEYS } from '../src/lib/storage-keys';
import { waitForAnimations } from './support/animations';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';

/** WCAG 2.2 AA (AGENTS.md §6): every rule axe has for levels A and AA up to 2.2. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** One page per template (P3); P5 and P8 add tool, preset, guide and admin templates. */
const PAGES = [
  '/',
  '/hi',
  '/image-tools',
  '/hi/exams',
  '/privacy',
  '/hi/about',
  '/contact',
  '/hi/contact',
  '/search?q=photo',
  '/offline',
  '/no-such-page',
  '/hi/no-such-page',
] as const;

const THEMES = ['light', 'dark'] as const;

/**
 * Legacy mode runs `axe.run()` inside the page. The default mode finishes each run in an extra
 * blank page, and opening it crashed Playwright's WebKit on Windows now and then (ADR-0043). The
 * rules are the same; only cross-origin frames go unchecked, and these pages have none.
 */
async function violationsOf(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).setLegacyMode().analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => ({
      target: node.target.join(' '),
      summary: node.failureSummary,
    })),
  }));
}

test('axe reports a planted violation, so a clean result means a checked page', async ({
  page,
}) => {
  await page.goto('/');
  // Planted before hydration, the button would be dropped by React as unexpected markup.
  await waitForHydration(page);
  await page.evaluate(() => {
    const planted = document.createElement('button');
    planted.id = 'planted-violation';
    document.querySelector('main')?.append(planted);
  });
  await expect(page.locator('#planted-violation')).toBeAttached();
  expect((await violationsOf(page)).map((violation) => violation.id)).toContain('button-name');
});

for (const theme of THEMES) {
  test.describe(`axe, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([key, value]) => {
          localStorage.setItem(key, value);
        },
        [STORAGE_KEYS.theme, theme] as const,
      );
    });

    for (const path of PAGES) {
      test(`${path} has no WCAG 2.2 AA violations`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await waitForAnimations(page);
        expect(await violationsOf(page)).toEqual([]);
      });
    }

    test('the contact form showing field errors has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/contact');
      const send = page.getByRole('button', { name: 'Send message' });
      await expect(send).toBeEnabled();
      await send.click();
      await expect(page.getByLabel('Your name')).toBeFocused();
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });
  });
}
