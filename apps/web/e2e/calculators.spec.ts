import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { waitForHydration } from './support/hydration';
import { shown } from './support/tool-files';

/**
 * Calculator pages end to end (AGENTS.md §17 P5, ADR-0069): the result is worked out as people
 * type, the settings a link can carry are mirrored in the address, and what people enter about
 * themselves (the date of birth, the CGPA) never is.
 */

/** The result box. The page's FAQ quotes the same examples, so assertions stay inside it. */
function resultBox(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true });
}

test.describe('age calculator', () => {
  test('gives the exact age on the date of a notification, without the birth date in the address', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/age-calculator?on=2026-08-01');
    await waitForHydration(page);
    const result = resultBox(page, 'Result');
    await expect(page.getByLabel('Age as on', { exact: true })).toHaveValue('2026-08-01');
    await expect(
      result.getByText('Enter your date of birth to see your exact age.', { exact: true }),
    ).toBeVisible();

    // A date field is filled by setting its value, not by typing.
    await page.getByLabel('Date of birth', { exact: true }).fill('2000-03-15');
    await expect(result.getByText('Age on 1 August 2026', { exact: true })).toBeVisible();
    await expect(result.getByText('26 years, 4 months and 17 days', { exact: true })).toBeVisible();
    await expect(result.locator('dd')).toHaveText([
      '316 months and 17 days',
      '1,376 weeks and 3 days',
      '9,635 days',
      '15 March 2027, in 226 days',
    ]);
    await expect(
      page.getByRole('status').filter({ hasText: 'Age on 1 August 2026: 26 years' }),
    ).toHaveCount(1);
    expect(new URL(page.url()).search).toBe('?on=2026-08-01');
    expect(browserErrors).toEqual([]);
  });

  test('marks a date of birth typed after the date of a link, and counts to today once that is cleared', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/age-calculator?on=2026-08-01');
    await waitForHydration(page);
    const result = resultBox(page, 'Result');
    const birth = page.getByLabel('Date of birth', { exact: true });
    const asOn = page.getByLabel('Age as on', { exact: true });
    // The link brought the "as on" date, so the date of birth, typed after it, is marked.
    await birth.fill('2027-01-01');
    await expect(birth).toHaveAttribute('aria-invalid', 'true');
    await expect(asOn).not.toHaveAttribute('aria-invalid', 'true');
    await expect(
      shown(page, 'The date of birth is after the “as on” date. Check both dates, then try again.'),
    ).toBeVisible();
    await expect(
      result.getByText('Fix what is marked in “Your details” to see the result.', { exact: true }),
    ).toBeVisible();

    await birth.fill('2000-03-15');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(asOn).toHaveValue('');
    await expect(page).toHaveURL(/\/age-calculator$/u);
    await expect(result.getByText(/^Age today, \d{1,2} \p{L}+ \d{4}$/u)).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
});

test.describe('CGPA to percentage', () => {
  test('converts with the formula chosen, shows the working and marks a CGPA it cannot convert', async ({
    page,
    browserErrors,
  }) => {
    await page.goto('/cgpa-to-percentage');
    await waitForHydration(page);
    const result = resultBox(page, 'Result');
    const cgpa = page.getByLabel('Your CGPA', { exact: true });
    const formula = page.getByRole('group', { name: 'Formula' });
    await cgpa.fill('7.05');
    // No formula is chosen for people (ADR-0062).
    await expect(
      result.getByText('Choose the formula your university uses to see the percentage.', {
        exact: true,
      }),
    ).toBeVisible();

    // The radio itself is visually hidden; people tap its label.
    await formula.getByText('CGPA × 9.5', { exact: true }).click();
    await expect(page).toHaveURL(/\/cgpa-to-percentage\?f=multiply-9-5$/u);
    await expect(result.getByText('66.98 %', { exact: true })).toBeVisible();
    await expect(result.getByText('7.05 × 9.5 = 66.98 %', { exact: true })).toBeVisible();
    await expect(result.getByText('Rounded to two decimal places.', { exact: true })).toBeVisible();

    await formula.getByText('Another formula', { exact: true }).click();
    await page.getByLabel('Multiply the CGPA by', { exact: true }).fill('10');
    await page.getByLabel('Then add', { exact: true }).fill('-7.5');
    await expect(page).toHaveURL(/\/cgpa-to-percentage\?f=custom&m=10&o=-7\.5$/u);
    await expect(result.getByText('7.05 × 10 − 7.5 = 63 %', { exact: true })).toBeVisible();
    await expect(result.getByText('Rounded to two decimal places.', { exact: true })).toHaveCount(
      0,
    );

    // 0.5 × 10 − 7.5 is below 0 %: the CGPA is marked with the CGPAs this formula converts.
    await cgpa.fill('0.5');
    await expect(cgpa).toHaveAttribute('aria-invalid', 'true');
    await expect(
      shown(
        page,
        'This formula works for a CGPA from 0.75 to 10. Check the CGPA you entered and the formula your university uses.',
      ),
    ).toBeVisible();
    await expect(
      result.getByText('Fix what is marked in “Your details” to see the result.', { exact: true }),
    ).toBeVisible();
    expect(new URL(page.url()).search).toBe('?f=custom&m=10&o=-7.5');
    expect(browserErrors).toEqual([]);
  });

  test('opens a settings link with its formula, in Hindi', async ({ page, browserErrors }) => {
    await page.goto('/hi/cgpa-to-percentage?f=subtract-0-75-multiply-10');
    await waitForHydration(page);
    const result = resultBox(page, 'नतीजा');
    await expect(page.getByRole('radio', { name: '(CGPA − 0.75) × 10' })).toBeChecked();
    await expect(
      result.getByText('प्रतिशत देखने के लिए अपना CGPA डालें।', { exact: true }),
    ).toBeVisible();
    await page.getByLabel('आपका CGPA', { exact: true }).fill('8');
    await expect(result.getByText('72.5 %', { exact: true })).toBeVisible();
    await expect(result.getByText('(8 − 0.75) × 10 = 72.5 %', { exact: true })).toBeVisible();
    expect(new URL(page.url()).search).toBe('?f=subtract-0-75-multiply-10');
    expect(browserErrors).toEqual([]);
  });
});
