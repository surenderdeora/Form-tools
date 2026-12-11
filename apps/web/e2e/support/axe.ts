import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** WCAG 2.2 AA (AGENTS.md §6): every rule axe has for levels A and AA up to 2.2. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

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
 * The site header is sticky. Wherever the last click or scroll left the page, part of the content
 * sits under it, and axe's target-size rule then counts the header's links and buttons as covering
 * those targets. At the top of the page the header covers nothing, while every target's own size
 * and spacing are checked as before. (Keyboard focus never ends up under the header: the page
 * keeps `scroll-padding-top` clear of it, WCAG 2.4.11.)
 */
async function scrollToTop(page: Page) {
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

/**
 * Legacy mode runs `axe.run()` inside the page. The default mode finishes each run in an extra
 * blank page, and opening it crashed Playwright's WebKit on Windows now and then (ADR-0043). The
 * rules are the same; only cross-origin frames go unchecked, and these pages have none.
 */
export async function violationsOf(page: Page) {
  await avoidFirefoxReflectionCrash(page);
  await scrollToTop(page);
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
