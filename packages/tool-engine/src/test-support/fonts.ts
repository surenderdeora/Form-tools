/** The site's font files for browser tests, served by the Vitest server from this package's dependencies. */
import { FONT_FILES, fontFilePath, type FontFile } from '@formtools/shared/fonts';
import type { FontSource } from '../text/fonts';

/**
 * The package folder, kept in a variable: Vite rewrites `new URL(template, import.meta.url)` into a
 * glob over the template, which does not reach into node_modules.
 */
const PACKAGE_ROOT = new URL('../../', import.meta.url).href;

export function fontSource(font: FontFile): FontSource {
  return {
    url: new URL(fontFilePath(font), PACKAGE_ROOT).href,
    unicodeRange: font.unicodeRange,
    weight: font.weight,
  };
}

/** Inter (Latin) and Noto Sans Devanagari, as the tool pages hand them to the engine. */
export const SITE_FONTS: readonly FontSource[] = [
  fontSource(FONT_FILES.latin),
  fontSource(FONT_FILES.devanagari),
];
