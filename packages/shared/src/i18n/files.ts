/** Node-only helpers for the i18n scripts (check and fallback generation). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isMessageTree, type MessageTree } from './catalog';
import { buildFallbackMessages, renderFallbackModule } from './fallback';
import { mapLocales, type Locale } from './index';

export const FALLBACK_MODULE_PATH = fileURLToPath(
  new URL('./generated/fallback-messages.ts', import.meta.url),
);

export function readCatalog(locale: Locale): MessageTree {
  const file = fileURLToPath(new URL(`./messages/${locale}.json`, import.meta.url));
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isMessageTree(parsed)) {
    throw new Error(`messages/${locale}.json must contain only nested objects of strings`);
  }
  return parsed;
}

/** The fallback module as it should be for the current catalogs. */
export function expectedFallbackModule(): string {
  return renderFallbackModule(buildFallbackMessages(mapLocales(readCatalog)));
}
