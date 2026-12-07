/**
 * CI check: every locale catalog has exactly the keys of the default locale, with the same ICU
 * placeholders, every error code has a message, and the generated fallback messages are up to
 * date. Run with `pnpm i18n:check`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { ERROR_CODE_LIST } from '../errors';
import { compareCatalogs, flattenCatalog } from './catalog';
import { expectedFallbackModule, FALLBACK_MODULE_PATH, readCatalog } from './files';
import { DEFAULT_LOCALE, LOCALES } from './index';

const reference = { locale: DEFAULT_LOCALE, catalog: readCatalog(DEFAULT_LOCALE) };
const others = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => ({
  locale,
  catalog: readCatalog(locale),
}));
const problems = compareCatalogs(reference, others);

const referenceKeys = flattenCatalog(reference.catalog).messages;
for (const code of ERROR_CODE_LIST) {
  if (!referenceKeys.has(`errors.${code}`)) {
    problems.push({ locale: DEFAULT_LOCALE, key: `errors.${code}`, problem: 'missing' });
  }
}

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(
      `[i18n] ${problem.locale}: ${problem.key} — ${problem.problem}${problem.detail === undefined ? '' : ` (${problem.detail})`}`,
    );
  }
  console.error(`[i18n] ${problems.length} problem(s) found.`);
  process.exit(1);
}

const generated = existsSync(FALLBACK_MODULE_PATH)
  ? readFileSync(FALLBACK_MODULE_PATH, 'utf8')
  : '';
if (generated !== expectedFallbackModule()) {
  console.error('[i18n] generated/fallback-messages.ts is out of date: run `pnpm i18n:fallback`.');
  process.exit(1);
}
console.log(`[i18n] ${LOCALES.length} catalogs, ${referenceKeys.size} keys each: OK`);
