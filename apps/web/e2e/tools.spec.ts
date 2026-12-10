import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Download, Locator, Page } from '@playwright/test';
import { inspectImage, type ImageInfo } from '@formtools/tool-engine/image/inspect';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';

/**
 * Tool pages end to end (AGENTS.md §17 P5): a real fixture goes in through the dropzone, the
 * engine processes it in the browser, and the downloaded file is read back and checked.
 */

const FIXTURES = fileURLToPath(new URL('../../../packages/tool-engine/fixtures/', import.meta.url));

function fixture(name: string): string {
  return `${FIXTURES}${name}`;
}

/** Engines differ in speed; a large photo may take a while on a busy test machine. */
const RESULT_TIMEOUT = 45_000;

/** Text on the page itself, not the copy the status line reads out to screen readers. */
function shown(page: Page, text: string | RegExp): Locator {
  return page.getByText(text).and(page.locator(':not([role="status"])'));
}

async function bytesOf(download: Download): Promise<Uint8Array> {
  return new Uint8Array(await readFile(await download.path()));
}

/** Clicks the download link and returns the file's name and what its bytes say. */
async function download(
  page: Page,
  name: RegExp,
): Promise<{ readonly name: string; readonly info: ImageInfo }> {
  const link = page.getByRole('link', { name });
  await expect(link).toBeVisible({ timeout: RESULT_TIMEOUT });
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const info = inspectImage(await bytesOf(file));
  if (!info.ok) throw info.error;
  return { name: file.suggestedFilename(), info: info.value };
}

test.describe('resize image to KB', () => {
  test('makes a photo fit the limit, shows the verdict and downloads the file', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.kind).toBe('jpeg');
    expect(result.info.bytes).toBeLessThanOrEqual(50_000);
    expect(result.info.hasMetadata).toBe(false);
    expect(result.name).toBe(
      `resize-image-to-kb-${String(result.info.width)}x${String(result.info.height)}-${String(
        Math.ceil(result.info.bytes / 1000),
      )}kb.jpg`,
    );
    await expect(shown(page, 'Meets JPG · ≤ 50 KB')).toBeVisible();
    // The workspace's status line tells screen readers (the toaster is a status region too).
    await expect(
      page.getByRole('status').filter({ hasText: 'photo.jpg is ready. Meets JPG' }),
    ).toHaveCount(1);
    expect(browserErrors).toEqual([]);
  });

  test('mirrors new settings in the address and processes the file again', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    await expect(shown(page, 'Meets JPG · ≤ 50 KB')).toBeVisible({ timeout: RESULT_TIMEOUT });
    await page.getByLabel('Maximum (KB)').fill('20');
    // The last result is out of date with the first keystroke, before the file is processed
    // again, so nobody downloads a file made with the old settings (checked once, not retried).
    expect(await page.getByRole('link', { name: /^Download resize-image-to-kb-/u }).count()).toBe(
      0,
    );
    await expect(page).toHaveURL(/\?max=20$/u);
    await expect(shown(page, 'Meets JPG · ≤ 20 KB')).toBeVisible({ timeout: RESULT_TIMEOUT });
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.bytes).toBeLessThanOrEqual(20_000);

    // The settings link opens the same settings.
    await page.goto('/resize-image-to-kb?max=30&w=300');
    await waitForHydration(page);
    await expect(page.getByLabel('Maximum (KB)')).toHaveValue('30');
    await expect(page.getByLabel('Width')).toHaveValue('300');
    expect(browserErrors).toEqual([]);
  });

  test('explains a setting that cannot work and waits until it is fixed', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    const max = page.getByLabel('Maximum (KB)');
    await max.fill('');
    await expect(max).toHaveAttribute('aria-invalid', 'true');
    await expect(shown(page, 'Enter a number.')).toBeVisible();
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    await expect(shown(page, 'Fix the settings marked below to continue.')).toBeVisible();
    await max.fill('40');
    const result = await download(page, /^Download resize-image-to-kb-/u);
    expect(result.info.bytes).toBeLessThanOrEqual(40_000);
    expect(browserErrors).toEqual([]);
  });

  test('says why a file cannot be used', async ({ page, browserErrors }) => {
    await page.goto('/resize-image-to-kb');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('random.bin'));
    await expect(shown(page, "This file type isn't supported here. Use JPG, ")).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
    expect(browserErrors).toEqual([]);
  });
});

test('the photo resizer makes the exact pixels inside the KB range', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/photo-resizer');
  await waitForHydration(page);
  await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
  const result = await download(page, /^Download photo-resizer-200x230-/u);
  expect(result.info).toMatchObject({ kind: 'jpeg', width: 200, height: 230 });
  expect(result.info.bytes).toBeGreaterThanOrEqual(20 * 1024);
  expect(result.info.bytes).toBeLessThanOrEqual(50_000);
  await expect(shown(page, 'Meets JPG · 20–50 KB · 200 × 230 px')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('increase image size raises a tiny picture to the minimum', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/increase-image-size-kb');
  await waitForHydration(page);
  await page.getByLabel('Choose a photo').setInputFiles(fixture('tiny.jpg'));
  const result = await download(page, /^Download increase-image-size-kb-/u);
  expect(result.info.kind).toBe('jpeg');
  expect(result.info.bytes).toBeGreaterThanOrEqual(20 * 1024);
  expect(result.info.bytes).toBeLessThanOrEqual(50_000);
  await expect(shown(page, 'Meets JPG · 20–50 KB')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test.describe('the signature resizer', () => {
  test('cleans a photographed signature to the exact pixels and KB', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/signature-resizer');
    await waitForHydration(page);
    await page.getByLabel('Choose a photo').setInputFiles(fixture('signature.jpg'));
    const result = await download(page, /^Download signature-resizer-140x60-/u);
    expect(result.info).toMatchObject({ kind: 'jpeg', width: 140, height: 60 });
    expect(result.info.bytes).toBeGreaterThanOrEqual(10 * 1024);
    expect(result.info.bytes).toBeLessThanOrEqual(20_000);
    await expect(shown(page, 'Meets JPG · 10–20 KB · 140 × 60 px')).toBeVisible();
    await expect(shown(page, /^The ink level was set automatically to \d+\./u)).toBeVisible();
    expect(browserErrors).toEqual([]);
  });

  test('uses the ink level of a settings link and explains padding that leaves no room', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/signature-resizer?ink=120');
    await waitForHydration(page);
    await page.getByLabel('Choose a photo').setInputFiles(fixture('signature.jpg'));
    await download(page, /^Download signature-resizer-140x60-/u);
    await expect(shown(page, /^The ink level was set automatically/u)).toHaveCount(0);
    await page.locator('summary', { hasText: 'More settings' }).click();
    await expect(page.getByLabel('Ink level')).toHaveValue('120');
    await page.getByLabel('Space around the signature').fill('30');
    await expect(shown(page, 'Enter a whole number from 0 to 29.')).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});

/** Names of the files in a ZIP archive, read from its central directory. */
function zipEntryNames(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Not a ZIP archive');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names: string[] = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('Damaged central directory');
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    names.push(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)));
    at += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

test('the image compressor processes a batch and downloads it as one ZIP', async ({
  page,
  browserErrors,
}) => {
  await page.goto('/image-compressor');
  await waitForHydration(page);
  await page
    .getByLabel('Choose photos')
    .setInputFiles([fixture('photo.jpg'), fixture('signature.jpg')]);
  await expect(page.getByRole('status').filter({ hasText: '2 files are ready.' })).toHaveCount(1, {
    timeout: RESULT_TIMEOUT,
  });
  const [archive] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download all (ZIP)' }).click(),
  ]);
  expect(archive.suggestedFilename()).toBe('image-compressor-2-files.zip');
  const names = zipEntryNames(await bytesOf(archive));
  expect(names).toHaveLength(2);
  for (const name of names) expect(name).toMatch(/^image-compressor-\d+x\d+-\d+kb\.jpg$/u);
  expect(browserErrors).toEqual([]);
});

test.describe('the image converter', () => {
  test('turns a transparent PNG into a JPG on white at the same pixels', async ({
    page,
    browserErrors,
  }) => {
    const original = inspectImage(new Uint8Array(await readFile(fixture('transparent.png'))));
    if (!original.ok) throw original.error;
    const { width, height } = original.value;
    await page.goto('/image-converter');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('transparent.png'));
    const result = await download(page, /^Download image-converter-/u);
    expect(result.info).toMatchObject({ kind: 'jpeg', width, height, hasAlpha: false });
    expect(result.name).toMatch(
      new RegExp(`^image-converter-${String(width)}x${String(height)}-\\d+kb\\.jpg$`, 'u'),
    );
    await expect(shown(page, `Meets JPG · ${String(width)} × ${String(height)} px`)).toBeVisible();
    expect(browserErrors).toEqual([]);
  });

  test('converts a batch to PNG, which has no quality to set', async ({ page, browserErrors }) => {
    await page.goto('/image-converter?fmt=png');
    await waitForHydration(page);
    await expect(page.getByLabel('Quality')).toHaveCount(0);
    await expect(
      shown(page, 'PNG is saved without any loss, so it has no quality setting.'),
    ).toBeVisible();
    await page
      .getByLabel('Choose photos')
      .setInputFiles([fixture('photo.jpg'), fixture('signature.jpg')]);
    await expect(page.getByRole('status').filter({ hasText: '2 files are ready.' })).toHaveCount(
      1,
      { timeout: RESULT_TIMEOUT },
    );
    const [archive] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download all (ZIP)' }).click(),
    ]);
    expect(archive.suggestedFilename()).toBe('image-converter-2-files.zip');
    const names = zipEntryNames(await bytesOf(archive));
    expect(names).toHaveLength(2);
    for (const name of names) expect(name).toMatch(/^image-converter-\d+x\d+-\d+kb\.png$/u);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('change image DPI', () => {
  test('writes the DPI into a JPG without touching its pixels', async ({ page, browserErrors }) => {
    const original = inspectImage(new Uint8Array(await readFile(fixture('density-300.jpg'))));
    if (!original.ok) throw original.error;
    await page.goto('/change-image-dpi?dpi=200');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('density-300.jpg'));
    const result = await download(page, /^Download change-image-dpi-/u);
    expect(result.info).toMatchObject({
      kind: 'jpeg',
      width: original.value.width,
      height: original.value.height,
      density: { x: 200, y: 200 },
    });
    await expect(shown(page, 'Meets JPG · 200 DPI')).toBeVisible();
    await expect(shown(page, 'The original file stated 300 DPI.')).toBeVisible();
    expect(browserErrors).toEqual([]);
  });

  test('saves a WebP as a JPG with the DPI', async ({ page, browserErrors }) => {
    await page.goto('/change-image-dpi');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('pattern.webp'));
    const result = await download(page, /^Download change-image-dpi-/u);
    expect(result.info).toMatchObject({ kind: 'jpeg', density: { x: 300, y: 300 } });
    await expect(
      shown(
        page,
        "This file's format can't store a DPI in this tool, so it was saved as JPG with the DPI.",
      ),
    ).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});

test.describe('the image size checker', () => {
  test('reads a photo, checks it against the form and links to the tool that fixes it', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/image-size-checker');
    await waitForHydration(page);
    await page.getByLabel('Choose photos').setInputFiles(fixture('photo.jpg'));
    // English pages group digits the Indian way (en-IN).
    await expect(shown(page, '2,70,414 bytes')).toBeVisible({ timeout: RESULT_TIMEOUT });
    await expect(shown(page, '1,200 × 900 px')).toBeVisible();
    await expect(shown(page, /^To check this file against a form, enter what/u)).toBeVisible();
    await expect(page.getByRole('link', { name: /^Fix it with/u })).toHaveCount(0);

    await page.getByLabel('Maximum (KB)').fill('300');
    // The radio itself is visually hidden; people tap its label.
    await page.getByRole('group', { name: 'Format' }).getByText('JPG', { exact: true }).click();
    await expect(page.getByRole('radio', { name: 'JPG', exact: true })).toBeChecked();
    await expect(page).toHaveURL(/\?max=300&fmt=jpeg$/u);
    await expect(shown(page, 'Meets JPG · ≤ 300 KB')).toBeVisible({ timeout: RESULT_TIMEOUT });
    await expect(
      page.getByRole('status').filter({ hasText: 'photo.jpg was checked. Meets JPG · ≤ 300 KB' }),
    ).toHaveCount(1);
    await expect(page.getByRole('link', { name: /^Fix it with/u })).toHaveCount(0);

    await page.getByLabel('Maximum (KB)').fill('50');
    await page.getByLabel('Width').fill('200');
    await page.getByLabel('Height').fill('230');
    await expect(shown(page, "Doesn't meet ≤ 50 KB · 200 × 230 px")).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
    // The photo resizer opens with the same limits; its own 20 KB minimum is cleared, because
    // the form named none. The link is followed inside the app, which renders the new page
    // before Next.js writes its address, so this also proves the address is read correctly.
    await page.getByRole('link', { name: 'Fix it with Photo Resizer for Exam Forms' }).click();
    await expect(page).toHaveURL(/\/photo-resizer\?min=$/u);
    await expect(page.getByLabel('Maximum (KB)')).toHaveValue('50');
    await expect(page.getByLabel('Minimum (KB)')).toHaveValue('');
    await expect(page.getByLabel('Width')).toHaveValue('200');
    await expect(page.getByLabel('Height')).toHaveValue('230');
    expect(browserErrors).toEqual([]);
  });

  test('checks the DPI and format of a batch, HEIC included, without decoding it', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/image-size-checker?dpi=200&fmt=jpeg');
    await waitForHydration(page);
    await page
      .getByLabel('Choose photos')
      .setInputFiles([fixture('density-300.png'), fixture('synthetic.heic')]);
    await expect(page.getByRole('status').filter({ hasText: '2 files were checked.' })).toHaveCount(
      1,
      { timeout: RESULT_TIMEOUT },
    );
    const rows = page.getByRole('listitem').filter({ has: page.getByText('density-300.png') });
    await expect(rows.getByText('300 DPI', { exact: true })).toBeVisible();
    await expect(rows.getByText("Doesn't meet JPG · 200 DPI")).toBeVisible();
    // A wrong format and DPI with no size asked for: the converter writes both.
    await expect(
      rows.getByRole('link', { name: 'Fix it with Image Converter (JPG, PNG, WebP)' }),
    ).toHaveAttribute('href', '/image-converter?fmt=jpeg&dpi=200');
    const heic = page.getByRole('listitem').filter({ has: page.getByText('synthetic.heic') });
    await expect(heic.getByText('3,024 × 4,032 px', { exact: true })).toBeVisible();
    await expect(heic.getByText('HEIC', { exact: true })).toBeVisible();
    await expect(heic.getByText('No DPI', { exact: true })).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});

test.describe('add name and date on photo', () => {
  test('prints the name and date inside the exact pixels and keeps them out of the address', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/add-name-date-on-photo');
    await waitForHydration(page);
    // Text is typed while nothing is being processed. WebKit here processes photos on the main
    // thread (its workers have no OffscreenCanvas), and once, under load, a Playwright fill that
    // landed during processing lost its text, with the field still focused and in place (20
    // instrumented runs did not repeat it). People type key by key, which that does not affect.
    // Anchored: "Strip height" under “More settings” is a label too.
    await page.getByLabel(/^Width/u).fill('200');
    await page.getByLabel(/^Height/u).fill('230');
    await expect(page).toHaveURL(/\/add-name-date-on-photo\?w=200&h=230$/u);
    await expect(shown(page, 'Enter a name, a date or both.')).toHaveCount(0);
    await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
    // Nothing to print yet, so the photo waits for a name or a date.
    await expect(shown(page, 'Fix the settings marked below to continue.')).toBeVisible();
    await expect(shown(page, 'Enter a name, a date or both.')).toBeVisible();
    await page.getByLabel('Name', { exact: true }).fill('RAHUL KUMAR');
    // A date field is filled by setting its value, not by typing.
    await page.getByLabel('Date', { exact: true }).fill('2026-03-07');
    const result = await download(page, /^Download add-name-date-on-photo-200x230-/u);
    expect(result.info).toMatchObject({ kind: 'jpeg', width: 200, height: 230 });
    expect(result.info.bytes).toBeLessThanOrEqual(50_000);
    expect(result.info.hasMetadata).toBe(false);
    await expect(shown(page, 'Meets JPG · ≤ 50 KB · 200 × 230 px')).toBeVisible();
    expect(page.url()).not.toMatch(/RAHUL|2026/u);
    expect(browserErrors).toEqual([]);
  });

  test('prints a Hindi name with today’s date, and the name alone once the date is cleared', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/hi/add-name-date-on-photo?df=DD.MM.YYYY');
    await waitForHydration(page);
    await page.getByLabel('फ़ोटो चुनें').setInputFiles(fixture('photo.jpg'));
    await page.getByLabel('नाम', { exact: true }).fill('राहुल कुमार');
    await page.getByRole('button', { name: 'आज', exact: true }).click();
    const date = page.getByLabel('तारीख़', { exact: true });
    await expect(date).toHaveValue(/^\d{4}-\d{2}-\d{2}$/u);
    await expect(page.getByRole('radio', { name: 'DD.MM.YYYY' })).toBeChecked();
    const dated = await download(page, /^add-name-date-on-photo-.+ डाउनलोड करें$/u);
    expect(dated.info.kind).toBe('jpeg');
    expect(dated.info.bytes).toBeLessThanOrEqual(50_000);
    // Without a size, the strip is added under the photo, which is wider than it is tall.
    expect(dated.info.height).toBeGreaterThan(dated.info.width * 0.75);

    await page.getByRole('button', { name: 'हटाएँ', exact: true }).click();
    await expect(date).toHaveValue('');
    await expect(page.getByRole('button', { name: 'आज', exact: true })).toBeVisible();
    // A name alone is enough to print, so nothing asks to be fixed.
    await expect(shown(page, 'आगे बढ़ने के लिए नीचे बताई गई सेटिंग्स ठीक करें।')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: /^photo\.jpg तैयार है।/u })).toHaveCount(
      1,
      { timeout: RESULT_TIMEOUT },
    );
    await expect(page).toHaveURL(/\/hi\/add-name-date-on-photo\?df=DD\.MM\.YYYY$/u);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('crop image', () => {
  test('crops to a shape, turns the photo and cuts the exact pixels typed', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/crop-image?aspect=3x4');
    await waitForHydration(page);
    await page.getByLabel('Choose a photo').setInputFiles(fixture('photo.jpg'));
    // The line under the photo that gives the size of the box.
    const size = shown(page, /^The cropped photo will be .+ px\.$/u);
    // The largest 3:4 box in the middle of the 1200 × 900 photo.
    await expect(size).toHaveText('The cropped photo will be 675 × 900 px.');
    await page.getByRole('button', { name: 'Turn right' }).click();
    await expect(size).toHaveText('The cropped photo will be 900 × 1,200 px.');
    await page.getByText('Type exact pixels', { exact: true }).click();
    await page.getByLabel('Width (px)').fill('600');
    // A 3:4 box keeps its shape: the height follows the width.
    await expect(page.getByLabel('Height (px)')).toHaveValue('800');
    await expect(size).toHaveText('The cropped photo will be 600 × 800 px.');
    const result = await download(page, /^Download crop-image-600x800-/u);
    expect(result.info).toMatchObject({ kind: 'jpeg', width: 600, height: 800 });
    expect(result.info.hasMetadata).toBe(false);
    await expect(shown(page, 'Meets JPG · 600 × 800 px')).toBeVisible();
    await expect(page).toHaveURL(/\/crop-image\?aspect=3x4$/u);
    expect(browserErrors).toEqual([]);
  });

  test('resizes and moves a free box by dragging, and takes it along when mirroring', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/hi/crop-image');
    await waitForHydration(page);
    await page.getByLabel('फ़ोटो चुनें').setInputFiles(fixture('photo.jpg'));
    const size = shown(page, /^क्रॉप की गई फ़ोटो .+ px की होगी।$/u);
    await expect(size).toHaveText('क्रॉप की गई फ़ोटो 1,200 × 900 px की होगी।');

    // The bottom-right corner dragged to the middle of the photo leaves a quarter of it. The
    // pointer goes to the handle first, which scrolls it into view, and then the photo is
    // measured where it is.
    const box = page.locator('[data-crop-box]');
    await page.locator('[data-crop-handle="se"]').hover();
    const photo = await box.boundingBox();
    if (photo === null) throw new Error('The crop box is not shown');
    await page.mouse.down();
    await page.mouse.move(photo.x + photo.width / 2, photo.y + photo.height / 2, { steps: 4 });
    await page.mouse.up();
    await page.getByText('सटीक पिक्सेल लिखें', { exact: true }).click();
    const width = Number(await page.getByLabel('चौड़ाई (px)').inputValue());
    const height = Number(await page.getByLabel('ऊँचाई (px)').inputValue());
    // Within a few pixels: the photo is drawn smaller than its pixels on screen.
    expect(Math.abs(width - 600)).toBeLessThanOrEqual(10);
    expect(Math.abs(height - 450)).toBeLessThanOrEqual(10);
    await expect(page.getByLabel('बाएँ से (px)')).toHaveValue('0');

    // Dragged past the right edge, the box stops at it.
    await box.hover();
    const quarter = await box.boundingBox();
    if (quarter === null) throw new Error('The crop box is not shown');
    await page.mouse.down();
    await page.mouse.move(
      quarter.x + quarter.width / 2 + photo.width / 2 + 10,
      quarter.y + quarter.height / 2,
      { steps: 4 },
    );
    await page.mouse.up();
    await expect(page.getByLabel('बाएँ से (px)')).toHaveValue(String(1200 - width));

    // Mirrored, the photo's right side is on the left, and the box with it. The file cut from
    // the box before is out of date at once (checked once, not retried).
    const file = new RegExp(`^crop-image-${String(width)}x${String(height)}-.+ डाउनलोड करें$`, 'u');
    await page.getByRole('button', { name: 'बाएँ-दाएँ पलटें' }).click();
    expect(await page.getByRole('link', { name: file }).count()).toBe(0);
    await expect(page.getByLabel('बाएँ से (px)')).toHaveValue('0');
    const result = await download(page, file);
    expect(result.info).toMatchObject({ kind: 'jpeg', width, height });
    await expect(page).toHaveURL(/\/hi\/crop-image$/u);
    expect(browserErrors).toEqual([]);
  });
});
