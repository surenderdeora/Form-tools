import { test as base } from '@playwright/test';

/** Status codes a test expects some responses to have, so the browser's report is not a failure. */
const EXPECTED_STATUS_MESSAGE = /status of 404|404 \(Not Found\)|Not Found/i;

interface Fixtures {
  /** Console errors and uncaught exceptions seen while the test ran (expected 404s excluded). */
  readonly browserErrors: string[];
}

export const test = base.extend<Fixtures>({
  // The second parameter hands the value to the test (named so it is not mistaken for React.use).
  browserErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && !EXPECTED_STATUS_MESSAGE.test(message.text())) {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => {
      errors.push(error.message);
    });
    await provide(errors);
  },
});

export { expect } from '@playwright/test';
