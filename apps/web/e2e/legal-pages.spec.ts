import type { Page, Request } from '@playwright/test';
import { expect, test } from './support/fixtures';

/** Builds without the API use the neutral placeholder name (AGENTS.md §1). */
const LEGAL_PAGES = [
  { path: '/about', lang: 'en', heading: 'About Site Name', text: 'We are not connected to any' },
  {
    path: '/privacy',
    lang: 'en',
    heading: 'Privacy policy',
    text: 'never uploaded to our servers',
  },
  { path: '/terms', lang: 'en', heading: 'Terms of use', text: 'Check before you submit' },
  {
    path: '/disclaimer',
    lang: 'en',
    heading: 'Disclaimer',
    text: 'Always check the official notification',
  },
  { path: '/cookies', lang: 'en', heading: 'Cookie policy', text: 'sets no cookies for visitors' },
  { path: '/hi/about', lang: 'hi', heading: 'Site Name के बारे में', text: 'से जुड़े नहीं हैं' },
  {
    path: '/hi/privacy',
    lang: 'hi',
    heading: 'प्राइवेसी पॉलिसी',
    text: 'वे कभी हमारे सर्वर पर अपलोड नहीं होतीं',
  },
  { path: '/hi/terms', lang: 'hi', heading: 'इस्तेमाल की शर्तें', text: 'जमा करने से पहले जाँच लें' },
  {
    path: '/hi/disclaimer',
    lang: 'hi',
    heading: 'अस्वीकरण',
    text: 'हमेशा आधिकारिक नोटिफ़िकेशन जाँचें',
  },
  { path: '/hi/cookies', lang: 'hi', heading: 'कुकी पॉलिसी', text: 'अपनी कोई कुकी सेट नहीं करती' },
] as const;

test.describe('legal pages', () => {
  for (const { path, lang, heading, text } of LEGAL_PAGES) {
    test(`${path} is indexable server HTML in its language`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(`<html lang="${lang}"`);
      expect(html).toContain('data-page-type="legal"');
      expect(html).toContain(heading);
      expect(html).toContain(text);
      expect(html).toContain(`<link rel="canonical" href="http://localhost:3000${path}"/>`);
      expect(html).not.toContain('noindex');
      expect(html).toContain('"@type":"BreadcrumbList"');
    });
  }

  test('the table of contents leads to each section', async ({ page, browserErrors }) => {
    await page.goto('/privacy');
    await page.waitForLoadState('networkidle');
    // One table of contents per layout: a disclosure on phones, a side list on wide screens.
    const contents = page.getByRole('navigation', { name: 'On this page' });
    await expect(contents).toHaveCount(1);
    const disclosure = contents.locator('summary');
    if (await disclosure.isVisible()) await disclosure.click();
    await contents.getByRole('link', { name: 'Your rights and choices' }).click();
    await expect(page).toHaveURL(/\/privacy#your-rights$/);
    await expect(
      page.getByRole('heading', { level: 2, name: 'Your rights and choices' }),
    ).toBeInViewport();
    expect(browserErrors).toEqual([]);
  });

  test('links between policies keep the language', async ({ page, browserErrors }) => {
    await page.goto('/hi/terms');
    const privacyLink = page.getByRole('article').getByRole('link', { name: 'प्राइवेसी पॉलिसी' });
    await expect(privacyLink).toHaveAttribute('href', '/hi/privacy');
    await privacyLink.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('प्राइवेसी पॉलिसी');
    expect(browserErrors).toEqual([]);
  });

  test('every legal page is linked from the footer', async ({ page }) => {
    await page.goto('/');
    const footer = page.getByRole('contentinfo');
    for (const [name, href] of [
      ['About us', '/about'],
      ['Contact', '/contact'],
      ['Privacy policy', '/privacy'],
      ['Terms of use', '/terms'],
      ['Disclaimer', '/disclaimer'],
      ['Cookie policy', '/cookies'],
    ] as const) {
      await expect(footer.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
    }
  });
});

const VALID_MESSAGE = 'The photo resizer did not open on my phone.';

async function openContactForm(page: Page, path = '/contact') {
  await page.goto(path);
  // Sending needs JavaScript: the button is enabled once the form has hydrated.
  await expect(page.getByRole('button', { name: /Send message|मैसेज भेजें/ })).toBeEnabled();
}

async function fillValidForm(page: Page) {
  await page.getByLabel('Your name').fill('Test Person');
  await page.getByLabel('Email address').fill('person@example.org');
  await page.getByLabel('Topic').selectOption('tool-problem');
  await page.getByLabel('Message').fill(VALID_MESSAGE);
}

test.describe('contact page', () => {
  test('server HTML holds the form, which waits for JavaScript to send', async ({ request }) => {
    const response = await request.get('/contact');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('data-page-type="contact"');
    expect(html).toContain('<noscript>');
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/);
    expect(html).toContain('href="/privacy"');
  });

  test('explains what to fix and moves focus to the first problem', async ({
    page,
    browserErrors,
  }) => {
    await openContactForm(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    const name = page.getByLabel('Your name');
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toHaveAccessibleDescription('Enter your name.');
    await expect(page.getByLabel('Email address')).toHaveAccessibleDescription(
      'We use it only to reply to you. Enter a valid email address, like name@example.com.',
    );
    await expect(page.getByLabel('Message')).toHaveAccessibleDescription(
      /Write at least 10 characters\.$/,
    );
    await name.fill('Test Person');
    await expect(name).not.toHaveAttribute('aria-invalid');
    await expect(page.getByText('Enter your name.')).toHaveCount(0);
    expect(browserErrors).toEqual([]);
  });

  test('privacy requests ask for the type of request', async ({ page }) => {
    await openContactForm(page);
    await fillValidForm(page);
    const type = page.getByLabel('Type of privacy request');
    await expect(type).toHaveCount(0);
    await page.getByLabel('Topic').selectOption('privacy-request');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(type).toBeFocused();
    await expect(type).toHaveAccessibleDescription('Choose the type of privacy request.');
    await type.selectOption('delete');
    await expect(type).not.toHaveAttribute('aria-invalid');
  });

  test('sends the message as JSON and confirms it', async ({ page, browserErrors }) => {
    const requests: Request[] = [];
    await page.route('**/v1/contact', async (route) => {
      requests.push(route.request());
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });
    await openContactForm(page);
    await fillValidForm(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('heading', { name: 'Message sent' })).toBeFocused();
    expect(requests).toHaveLength(1);
    expect(requests[0]?.method()).toBe('POST');
    expect(requests[0]?.postDataJSON()).toEqual({
      name: 'Test Person',
      email: 'person@example.org',
      category: 'tool-problem',
      message: VALID_MESSAGE,
      locale: 'en',
    });
    await page.getByRole('button', { name: 'Send another message' }).click();
    await expect(page.getByLabel('Your name')).toHaveValue('');
    expect(browserErrors).toEqual([]);
  });

  test('shows the fields the API rejected', async ({ page }) => {
    await page.route('**/v1/contact', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'urn:formtools:problem:validation-failed',
          title: 'Bad Request',
          status: 400,
          code: 'VALIDATION_FAILED',
          detail: 'Bad Request',
          requestId: 'e2e',
          errors: [{ path: 'body.email', message: 'Invalid email address' }],
        }),
      });
    });
    await openContactForm(page);
    await fillValidForm(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    const alert = page.getByRole('alert').filter({ hasText: "Your message wasn't sent" });
    await expect(alert).toContainText('Check the highlighted fields');
    const email = page.getByLabel('Email address');
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
  });

  test('says when the message cannot be sent because the API is down', async ({ page }) => {
    await openContactForm(page);
    await fillValidForm(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    const alert = page.getByRole('alert').filter({ hasText: "Your message wasn't sent" });
    await expect(alert).toContainText(/Try again|try this action again/);
    await expect(page.getByLabel('Your name')).toHaveValue('Test Person');
  });

  test('keeps the honeypot away from people and assistive technology', async ({ page }) => {
    await openContactForm(page);
    await expect(page.getByRole('textbox', { name: 'Leave this field empty' })).toHaveCount(0);
    await expect(page.locator('input[name="website"]')).not.toBeInViewport();
    await expect(page.locator('input[name="website"]')).toHaveAttribute('tabindex', '-1');
  });

  test('the Hindi form speaks Hindi', async ({ page, browserErrors }) => {
    await openContactForm(page, '/hi/contact');
    await page.getByRole('button', { name: 'मैसेज भेजें' }).click();
    await expect(page.getByLabel('आपका नाम')).toHaveAccessibleDescription('अपना नाम लिखें।');
    expect(browserErrors).toEqual([]);
  });
});
