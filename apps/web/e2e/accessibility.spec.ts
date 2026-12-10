import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { STORAGE_KEYS } from '../src/lib/storage-keys';
import { waitForAnimations } from './support/animations';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { fixture, RESULT_TIMEOUT } from './support/tool-files';

/** WCAG 2.2 AA (AGENTS.md §6): every rule axe has for levels A and AA up to 2.2. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const PHOTO_FIXTURE = fixture('photo.jpg');

/** One page per template (P3, P5); P8 adds the admin templates. */
const PAGES = [
  '/',
  '/hi',
  '/resize-image-to-kb',
  '/hi/resize-image-to-kb',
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
 * Playwright's Firefox 159 crashes the whole tab when a page reads `ariaLabelledByElements` after a
 * Web Worker has finished a tool task in it (ADR-0043 amendment). The site never reads it, but axe
 * does, and falls back to the `aria-labelledby` attribute when the property is null, exactly as in
 * a browser without ARIA element reflection. Hiding the getter keeps every rule running.
 */
async function avoidFirefoxReflectionCrash(page: Page) {
  if (page.context().browser()?.browserType().name() !== 'firefox') return;
  await page.evaluate(() => {
    Object.defineProperty(Element.prototype, 'ariaLabelledByElements', {
      configurable: true,
      get: () => null,
    });
  });
}

/**
 * Legacy mode runs `axe.run()` inside the page. The default mode finishes each run in an extra
 * blank page, and opening it crashed Playwright's WebKit on Windows now and then (ADR-0043). The
 * rules are the same; only cross-origin frames go unchecked, and these pages have none.
 */
async function violationsOf(page: Page) {
  await avoidFirefoxReflectionCrash(page);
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

    test('a tool showing a result and a setting error has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/resize-image-to-kb');
      await waitForHydration(page);
      await page.getByLabel('Choose photos').setInputFiles(PHOTO_FIXTURE);
      await expect(page.getByRole('link', { name: /^Download resize-image-to-kb-/u })).toBeVisible({
        timeout: RESULT_TIMEOUT,
      });
      await page.getByLabel('Width').fill('12.5');
      await expect(page.getByLabel('Width')).toHaveAttribute('aria-invalid', 'true');
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('the image size checker showing a failed check has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/image-size-checker?max=100&w=200&h=230');
      await waitForHydration(page);
      await page.getByLabel('Choose photos').setInputFiles(PHOTO_FIXTURE);
      await expect(page.getByRole('link', { name: /^Fix it with/u })).toBeVisible({
        timeout: RESULT_TIMEOUT,
      });
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('add name and date on photo asking for the text has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/add-name-date-on-photo');
      await waitForHydration(page);
      await page.getByLabel('Choose a photo').setInputFiles(PHOTO_FIXTURE);
      await expect(page.getByText('Enter a name, a date or both.')).toBeVisible();
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('crop image with its box and exact pixels open has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/crop-image?aspect=3x4');
      await waitForHydration(page);
      await page.getByLabel('Choose a photo').setInputFiles(PHOTO_FIXTURE);
      await page.getByText('Type exact pixels', { exact: true }).click();
      await expect(page.getByLabel('Width (px)')).toHaveValue('675');
      await expect(page.getByRole('link', { name: /^Download crop-image-675x900-/u })).toBeVisible({
        timeout: RESULT_TIMEOUT,
      });
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('merge PDF with its files in order and the merged file has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/merge-pdf');
      await waitForHydration(page);
      await page
        .getByLabel('Choose PDFs')
        .setInputFiles([fixture('multipage.pdf'), fixture('single.pdf')]);
      await expect(page.getByRole('link', { name: /^Download merge-pdf-/u })).toBeVisible({
        timeout: RESULT_TIMEOUT,
      });
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('PDF to JPG with out-of-date pages and a setting error has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/pdf-to-jpg?dpi=72');
      await waitForHydration(page);
      await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
      await expect(page.getByRole('button', { name: 'Download all (ZIP)' })).toBeEnabled({
        timeout: RESULT_TIMEOUT,
      });
      // The pages stay listed, greyed and without their downloads, until the DPI is fixed.
      await page.getByLabel('Resolution (DPI)').fill('1000');
      await expect(page.getByLabel('Resolution (DPI)')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByRole('button', { name: 'Download all (ZIP)' })).toBeDisabled();
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('the age calculator marking the "as on" date has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/age-calculator');
      await waitForHydration(page);
      await page.getByLabel('Date of birth', { exact: true }).fill('2000-03-15');
      // Changed last, the "as on" date is the one marked; its button now says "Clear".
      const asOn = page.getByLabel('Age as on', { exact: true });
      await asOn.fill('1999-01-01');
      await expect(asOn).toHaveAttribute('aria-invalid', 'true');
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('CGPA to percentage with a formula of one’s own and a marked CGPA has no WCAG 2.2 AA violations', async ({
      page,
    }) => {
      await page.goto('/cgpa-to-percentage?f=custom&m=10&o=-7.5');
      await waitForHydration(page);
      const cgpa = page.getByLabel('Your CGPA', { exact: true });
      await cgpa.fill('0.5');
      await expect(cgpa).toHaveAttribute('aria-invalid', 'true');
      await waitForAnimations(page);
      expect(await violationsOf(page)).toEqual([]);
    });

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
