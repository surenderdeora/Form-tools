import type { Page } from '@playwright/test';
import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { violationsOf } from './support/axe';
import { E2E_BASE_URL, E2E_DATA_BASE_URL } from './support/constants';
import { SHOW_PRESETS_TIMEOUT, showFixturePresets } from './support/data-server';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { downloadFile, fixture, RESULT_TIMEOUT, shown } from './support/tool-files';

/**
 * Exam, passport and visa presets in the tools (AGENTS.md §6, ADR-0071), on the data server,
 * whose stub API publishes the fixture presets: picking one sets the tool, a link with it opens
 * the tool set, and the file the tool makes meets it.
 */
test.use({ baseURL: E2E_DATA_BASE_URL });

const PAGES = [
  '/photo-resizer',
  '/hi/photo-resizer',
  '/signature-resizer',
  '/image-size-checker',
  '/compress-pdf',
] as const;

test.beforeAll(async ({ playwright }) => {
  test.setTimeout(SHOW_PRESETS_TIMEOUT);
  const request = await playwright.request.newContext();
  await showFixturePresets(request, PAGES);
  await request.dispose();
});

/** Clicks the download link and returns the file's name and what its bytes say. */
async function download(page: Page, name: RegExp): Promise<ImageInfo> {
  const file = await downloadFile(page, name);
  const info = inspectImage(file.bytes);
  if (!info.ok) throw info.error;
  return info.value;
}

function picker(page: Page, label = 'Exam or form') {
  return page.getByRole('combobox', { name: label });
}

/** The picker's options (the unit and format lists of a tool have options too). */
function options(page: Page, label = 'Exam or form') {
  return page.getByRole('listbox', { name: label }).getByRole('option');
}

function option(page: Page, name: string, label = 'Exam or form') {
  return page.getByRole('listbox', { name: label }).getByRole('option', { name, exact: true });
}

test('the photo resizer takes its sizes from the exam a person picks', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/photo-resizer');
  await waitForHydration(page);
  await picker(page).fill('recruitment');
  // Screen readers hear how many options the typing left.
  await expect(page.getByText('1 match', { exact: true })).toBeAttached();
  await option(page, 'Example Recruitment Exam · Photo').click();
  await expect(picker(page)).toHaveValue('Example Recruitment Exam · Photo');
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('40');
  await expect(page.getByLabel('Minimum (KB)')).toHaveValue('15');
  await expect(page.getByLabel('Width')).toHaveValue('240');
  await expect(page.getByLabel('Height')).toHaveValue('320');
  await expect(page).toHaveURL(/[?&]preset=example-recruitment-exam\.1(?:&|$)/u);
  await expect(
    page.getByText('Set as the official notice asks, verified on 1 December 2026.'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'All its requirements and the source' }),
  ).toHaveAttribute('href', '/exams/example-recruitment-exam');

  await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  const result = await download(page, /^Download photo-resizer-240x320-/u);
  expect(result).toMatchObject({ kind: 'jpeg', width: 240, height: 320 });
  expect(result.bytes).toBeGreaterThanOrEqual(15 * 1024);
  expect(result.bytes).toBeLessThanOrEqual(40_000);
  await expect(shown(page, 'Meets JPG · 15–40 KB · 240 × 320 px')).toBeVisible();

  // A size changed by hand is no longer the exam's, so the picker and the address let it go.
  await page.getByLabel('Maximum (KB)').fill('60');
  await expect(picker(page)).toHaveValue('');
  await expect(page).not.toHaveURL(/preset=/u);
  expect(browserErrors).toEqual([]);
});

test('a link with an exam signature opens the signature resizer set for it', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/signature-resizer?preset=example-recruitment-exam.2');
  await waitForHydration(page);
  await expect(picker(page)).toHaveValue('Example Recruitment Exam · Signature');
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('15');
  await expect(page.getByLabel('Minimum (KB)')).toHaveValue('5');
  await expect(page.getByLabel('Width')).toHaveValue('160');
  await expect(page.getByLabel('Height')).toHaveValue('80');

  await page.getByLabel('Choose a photo').setInputFiles(fixture('signature.jpg'));
  const result = await download(page, /^Download signature-resizer-160x80-/u);
  expect(result).toMatchObject({ kind: 'jpeg', width: 160, height: 80 });
  expect(result.bytes).toBeGreaterThanOrEqual(5 * 1024);
  expect(result.bytes).toBeLessThanOrEqual(15_000);
  await expect(shown(page, 'Meets JPG · 5–15 KB · 160 × 80 px')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('the size checker finds a passport by keyboard and checks a photo against it', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/image-size-checker');
  await waitForHydration(page);
  const input = picker(page);
  await input.fill('no such form');
  await expect(
    page.getByText(
      'No exam or form matches “no such form”. Enter the sizes from your notice below.',
    ),
  ).toBeVisible();
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await input.press('Escape');
  await expect(input).toHaveValue('');

  await input.pressSequentially('passport');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  await expect(options(page)).toHaveText(['Example passport · Photo']);
  await input.press('Enter');
  await expect(input).toHaveValue('Example passport · Photo');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(input).toBeFocused();
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('240');
  await expect(page.getByLabel('Width')).toHaveValue('600');
  await expect(page.getByLabel('Height')).toHaveValue('600');
  await expect(page.getByRole('radio', { name: 'JPG', exact: true })).toBeChecked();

  // The fixture photo is a JPG of 1,200 × 900 px and 2,70,414 bytes: the verdict names the
  // limits it misses.
  await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
  await expect(shown(page, "Doesn't meet ≤ 240 KB · 600 × 600 px")).toBeVisible({
    timeout: RESULT_TIMEOUT,
  });
  expect(browserErrors).toEqual([]);
});

test('compress PDF takes the size limit of the exam document', async ({ page, browserErrors }) => {
  await page.goto('/compress-pdf');
  await waitForHydration(page);
  await picker(page).click();
  await expect(options(page)).toHaveText(['Example Recruitment Exam · Document']);
  await option(page, 'Example Recruitment Exam · Document').click();
  await expect(page.getByRole('radio', { name: 'Under a size limit' })).toBeChecked();
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('300');
  await expect(page).toHaveURL(/[?&]preset=example-recruitment-exam\.3(?:&|$)/u);
  expect(browserErrors).toEqual([]);
});

test('the Hindi photo resizer names the exam in Hindi and finds it by its English name', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/hi/photo-resizer');
  await waitForHydration(page);
  await picker(page, 'परीक्षा या फ़ॉर्म').fill('recruitment');
  await option(page, 'उदाहरण भर्ती परीक्षा · फ़ोटो', 'परीक्षा या फ़ॉर्म').click();
  await expect(page.getByLabel('चौड़ाई')).toHaveValue('240');
  await expect(
    page.getByText('आधिकारिक नोटिस के हिसाब से सेट है, 1 दिसंबर 2026 को जाँचा गया।'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'इसकी सभी ज़रूरतें और स्रोत' })).toHaveAttribute(
    'href',
    '/hi/exams/example-recruitment-exam',
  );
  expect(browserErrors).toEqual([]);
});

test('the open picker meets WCAG 2.2 AA', async ({ page }) => {
  await page.goto('/photo-resizer');
  await waitForHydration(page);
  await picker(page).fill('example');
  await expect(page.getByRole('listbox', { name: 'Exam or form' })).toBeVisible();
  await expect(options(page)).toHaveCount(2);
  expect(await violationsOf(page)).toEqual([]);
});

test('pages built while the API is down have no picker', async ({ page }) => {
  await page.goto(`${E2E_BASE_URL}/photo-resizer`);
  await waitForHydration(page);
  await expect(page.getByLabel('Choose a photo')).toBeAttached();
  await expect(picker(page)).toHaveCount(0);
});
