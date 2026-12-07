import { isMessageTree, type MessageTree } from './catalog';
import type { Locale } from './index';

/**
 * Loads one locale's message catalog. Bundlers include every file in ./messages, so adding a
 * locale needs no code change here. `pnpm i18n:check` reports exactly which key is malformed.
 */
export async function loadMessages(locale: Locale): Promise<MessageTree> {
  const loaded: unknown = await import(`./messages/${locale}.json`);
  const catalog =
    typeof loaded === 'object' && loaded !== null && 'default' in loaded ? loaded.default : loaded;
  if (!isMessageTree(catalog)) {
    throw new Error(`messages/${locale}.json must contain only nested objects of strings`);
  }
  return catalog;
}
