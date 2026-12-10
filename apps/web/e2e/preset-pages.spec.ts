import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { openPdf } from '@formtools/tool-engine/pdf/open';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { downloadFile, fixture, shown } from './support/tool-files';

/**
 * Size preset pages (AGENTS.md §5, §17 P5): each opens its tool with the preset's settings, states
 * what it sets with the exact bytes, and its download meets the preset. One page of each kind:
 * a KB limit for images, a KB limit for PDFs, exact pixels for a photo and for a signature.
 */

function imageInfo(bytes: Uint8Array): ImageInfo {
  const info = inspectImage(bytes);
  if (!info.ok) throw info.error;
  return info.value;
}

test('resize image to 20 KB starts at its limit, states the bytes and meets them', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/resize-image-to-20kb');
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Resize image to 20 KB');
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('20');
  await expect(page.getByLabel('Minimum (KB)')).toHaveValue('');
  await expect(
    page.getByRole('row', { name: 'Largest file size 20 KB (20,000 bytes)' }),
  ).toBeVisible();
  await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
  const file = await downloadFile(page, /^Download resize-image-to-kb-/u);
  const info = imageInfo(file.bytes);
  expect(info).toMatchObject({ kind: 'jpeg', hasMetadata: false });
  expect(info.bytes).toBeLessThanOrEqual(20_000);
  await expect(shown(page, 'Meets JPG · ≤ 20 KB')).toBeVisible();
  // The preset's limit is the page's own default, so the address carries no settings.
  await expect(page).toHaveURL(/\/resize-image-to-20kb$/u);
  expect(browserErrors).toEqual([]);
});

test('compress PDF to 200 KB opens under its limit and keeps every page', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/compress-pdf-to-200kb');
  await waitForHydration(page);
  await expect(page.getByRole('radio', { name: 'Under a size limit' })).toBeChecked();
  await expect(page.getByLabel('Maximum (KB)')).toHaveValue('200');
  await expect(
    page.getByRole('row', { name: 'Largest file size 200 KB (2,00,000 bytes)' }),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: 'Format PDF' })).toBeVisible();
  await page.getByLabel('Choose a PDF').setInputFiles(fixture('multipage.pdf'));
  const file = await downloadFile(page, /^Download compress-pdf-/u);
  expect(file.bytes.length).toBeLessThanOrEqual(200_000);
  const opened = await openPdf(file.bytes, { maxBytes: Number.POSITIVE_INFINITY });
  if (!opened.ok) throw opened.error;
  expect(opened.value.getPageCount()).toBe(3);
  await expect(shown(page, 'Meets ≤ 200 KB · 3 pages')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('resize photo to 600 × 600 pixels keeps exactly those pixels', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/resize-image-to-600x600-pixels');
  await waitForHydration(page);
  await expect(page.getByLabel('Width')).toHaveValue('600');
  await expect(page.getByLabel('Height')).toHaveValue('600');
  await expect(page.getByRole('row', { name: 'Size in pixels 600 × 600 pixels' })).toBeVisible();
  await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  const file = await downloadFile(page, /^Download photo-resizer-600x600-/u);
  const info = imageInfo(file.bytes);
  expect(info).toMatchObject({ kind: 'jpeg', width: 600, height: 600 });
  expect(info.bytes).toBeLessThanOrEqual(50_000);
  await expect(shown(page, 'Meets JPG · ≤ 50 KB · 600 × 600 px')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('the Hindi signature page makes a clean 140 × 60 signature', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/hi/resize-image-to-140x60-pixels');
  await waitForHydration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'सिग्नेचर को 140 × 60 पिक्सेल का बनाएँ',
  );
  await page.getByLabel('फ़ोटो चुनें').setInputFiles(fixture('signature.jpg'));
  const file = await downloadFile(page, /^signature-resizer-140x60-/u);
  const info = imageInfo(file.bytes);
  expect(info).toMatchObject({ kind: 'jpeg', width: 140, height: 60 });
  expect(info.bytes).toBeLessThanOrEqual(20_000);
  expect(browserErrors).toEqual([]);
});
