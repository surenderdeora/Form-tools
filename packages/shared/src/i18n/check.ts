/**
 * CI check: every locale catalog has exactly the keys of the default locale, with the same ICU
 * placeholders, and every error code has a message. Run with `pnpm i18n:check`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ERROR_CODE_LIST } from '../errors';
import { compareCatalogs, flattenCatalog, type Catalog } from './catalog';
import { DEFAULT_LOCALE, LOCALES } from './index';

function load(locale: string): Catalog {
  const file = fileURLToPath(new URL(`./messages/${locale}.json`, import.meta.url));
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`messages/${locale}.json must contain a JSON object`);
  }
  return parsed as Catalog;
}

const reference = { locale: DEFAULT_LOCALE, catalog: load(DEFAULT_LOCALE) };
const others = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => ({
  locale,
  catalog: load(locale),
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
console.log(`[i18n] ${LOCALES.length} catalogs, ${referenceKeys.size} keys each: OK`);
