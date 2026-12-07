import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { STORAGE_KEYS } from '../src/lib/storage-keys';
import { waitForAnimations } from './support/animations';
import { expect, test } from './support/fixtures';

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

async function violationsOf(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => ({
      target: node.target.join(' '),
      summary: node.failureSummary,
    })),
  }));
}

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
