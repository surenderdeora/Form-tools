/** Regenerates ./generated/fallback-messages.ts from the catalogs (`pnpm i18n:fallback`). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expectedFallbackModule, FALLBACK_MODULE_PATH } from './files';

mkdirSync(dirname(FALLBACK_MODULE_PATH), { recursive: true });
writeFileSync(FALLBACK_MODULE_PATH, expectedFallbackModule());
console.log(`[i18n] wrote ${FALLBACK_MODULE_PATH}`);
