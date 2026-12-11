import type { Page } from '@playwright/test';
import { inspectImage } from '@formtools/tool-engine/image/inspect';
import { waitForAnimations } from './support/animations';
import { violationsOf } from './support/axe';
import { E2E_DATA_BASE_URL } from './support/constants';
import { SHOW_PRESETS_TIMEOUT, showFixturePresets } from './support/data-server';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { downloadFile, fixture, RESULT_TIMEOUT, shown } from './support/tool-files';

/**
 * The passport photo maker (AGENTS.md §5, ADR-0072), on the data server, whose stub API publishes
 * the fixture passport (600 × 600 pixels, up to 240 KB): the photo it makes has the exact size and
 * file size of the passport chosen, and the box keeps the photo's shape.
 */
test.use({ baseURL: E2E_DATA_BASE_URL });

test.beforeAll(async ({ playwright }) => {
  test.setTimeout(SHOW_PRESETS_TIMEOUT);
  const request = await playwright.request.newContext();
  await showFixturePresets(request, ['/passport-photo-maker', '/hi/passport-photo-maker']);
  await request.dispose();
});

const REQUIRED = 'Choose the passport or visa the photo is for.';

function picker(page: Page) {
  return page.getByRole('combobox', { name: 'Passport or visa' });
}

test('makes the exact photo of the passport chosen, from the box people place', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/passport-photo-maker');
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passport and visa photo maker');
  // An empty page asks for nothing; a photo waiting for a passport does.
  await expect(page.getByText(REQUIRED)).toHaveCount(0);
  await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  await expect(page.getByText(REQUIRED)).toBeVisible();
  await expect(picker(page)).toHaveAttribute('aria-invalid', 'true');

  await picker(page).fill('zz');
  await page
    .getByRole('listbox', { name: 'Passport or visa' })
    .getByRole('option', { name: 'Example passport · Photo', exact: true })
    .click();
  await expect(page.getByText(REQUIRED)).toHaveCount(0);
  await expect(page).toHaveURL(/[?&]preset=example-passport\.1(?:&|$)/u);
  await expect(page.getByText('The photo will be 600 × 600 px.')).toBeVisible();
  // The box has the photo's shape: typing its width sets its height too.
  await page.getByText('Type exact pixels').click();
  await page.getByLabel('Width (px)').fill('500');
  await expect(page.getByLabel('Height (px)')).toHaveValue('500');

  const file = await downloadFile(page, /^Download passport-photo-maker-600x600-/u);
  const info = inspectImage(file.bytes);
  if (!info.ok) throw info.error;
  expect(info.value).toMatchObject({ kind: 'jpeg', width: 600, height: 600, hasMetadata: false });
  expect(info.value.bytes).toBeLessThanOrEqual(240_000);
  await expect(shown(page, 'Meets JPG · ≤ 240 KB · 600 × 600 px')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('a link with the passport opens the tool set up, in Hindi too', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/hi/passport-photo-maker?preset=example-passport.1');
  await waitForHydration(page);
  await expect(page.getByRole('combobox', { name: 'पासपोर्ट या वीज़ा' })).toHaveValue(
    'उदाहरण पासपोर्ट · फ़ोटो',
  );
  await page.getByLabel('फ़ोटो चुनें').setInputFiles(fixture('photo.jpg'));
  await expect(page.getByText('फ़ोटो 600 × 600 px की बनेगी।')).toBeVisible();
  const file = await downloadFile(page, /^passport-photo-maker-600x600-/u);
  expect(file.name).toMatch(/^passport-photo-maker-600x600-\d+kb\.jpg$/u);
  expect(browserErrors).toEqual([]);
});

test('the page with a photo and the chosen passport has no accessibility violations', async ({
  page,
}) => {
  await page.goto('/passport-photo-maker?preset=example-passport.1');
  await waitForHydration(page);
  await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  await expect(page.getByText('The photo will be 600 × 600 px.')).toBeVisible();
  await page.getByText('Type exact pixels').click();
  await expect(
    page.getByRole('link', { name: /^Download passport-photo-maker-600x600-/u }),
  ).toBeVisible({ timeout: RESULT_TIMEOUT });
  await waitForAnimations(page);
  expect(await violationsOf(page)).toEqual([]);
});
