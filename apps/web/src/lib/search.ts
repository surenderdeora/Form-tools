/**
 * Tool search for the command palette and /search (AGENTS.md §5). Runs in the browser over a
 * small index built from the tool registry: localized titles plus English and Hinglish search
 * terms, so "photo ka size kam karna" finds the KB resizer and "pdf 200kb" finds the preset.
 */
import type { ToolIcon } from '@formtools/shared/tools';

export interface SearchEntry {
  readonly id: string;
  readonly kind: 'tool' | 'preset';
  readonly title: string;
  readonly description: string;
  /** Localized path. */
  readonly href: string;
  readonly icon: ToolIcon;
  readonly terms: readonly string[];
  /** Lower ranks first when scores tie. */
  readonly popularity: number;
}

/** Filler words in English and Hinglish queries that say nothing about the tool. */
const STOP_WORDS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'the',
  'to',
  'in',
  'of',
  'for',
  'my',
  'how',
  'online',
  'free',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'me',
  'mein',
  'hai',
  'kaise',
  'kare',
  'karen',
  'karna',
  'kar',
]);

/** Share of meaningful query words an entry must contain to be shown. */
const MIN_MATCH_RATIO = 0.6;

/**
 * Lowercases, splits numbers from units (`20kb` → `20 kb`), drops punctuation and evens out
 * Devanagari spelling variants (nukta, chandrabindu) that people type inconsistently.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('़', '')
    .replaceAll('ँ', 'ं')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeSearchText(text);
  return normalized === '' ? [] : normalized.split(' ');
}

const isNumber = (token: string) => /^\p{N}+$/u.test(token);

/**
 * Numbers match exactly (20 is not 200); words also match by prefix while typing, once the word
 * typed has `minPrefix` letters.
 */
export function wordMatches(word: string, token: string, minPrefix = 2): boolean {
  if (word === token) return true;
  return !isNumber(token) && token.length >= minPrefix && word.startsWith(token);
}

/** The words of a query that say something ("photo ka size" → photo, size), or all of them. */
export function meaningfulTokens(tokens: readonly string[]): readonly string[] {
  const meaningful = tokens.filter((token) => !STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : tokens;
}

interface Scored {
  readonly entry: SearchEntry;
  readonly score: number;
}

function scoreEntry(entry: SearchEntry, tokens: readonly string[], phrase: string): Scored | null {
  const titleWords = tokenize(entry.title);
  const phrases = [entry.title, ...entry.terms].map(normalizeSearchText);
  const words = new Set([
    ...titleWords,
    ...entry.terms.flatMap(tokenize),
    ...tokenize(entry.description),
  ]);
  let matched = 0;
  let inTitle = 0;
  for (const token of tokens) {
    if ([...words].some((word) => wordMatches(word, token))) matched += 1;
    if (titleWords.some((word) => wordMatches(word, token))) inTitle += 1;
  }
  if (matched === 0 || matched / tokens.length < MIN_MATCH_RATIO) return null;
  const phraseBonus = phrases.some((candidate) => candidate.includes(phrase)) ? 25 : 0;
  const score = (matched / tokens.length) * 100 + phraseBonus + inTitle * 5;
  return { entry, score };
}

/** Most results the palette lists at once (its live region announces 0 to this many). */
export const PALETTE_RESULT_LIMIT = 8;

export function searchEntries(
  entries: readonly SearchEntry[],
  query: string,
  limit = PALETTE_RESULT_LIMIT,
): SearchEntry[] {
  const all = tokenize(query);
  if (all.length === 0) return [];
  const tokens = meaningfulTokens(all);
  const phrase = all.join(' ');
  return entries
    .map((entry) => scoreEntry(entry, tokens, phrase))
    .filter((result): result is Scored => result !== null)
    .sort((a, b) => b.score - a.score || a.entry.popularity - b.entry.popularity)
    .slice(0, limit)
    .map((result) => result.entry);
}

/** What the palette shows before anything is typed. */
export function popularEntries(entries: readonly SearchEntry[], limit = 6): SearchEntry[] {
  return [...entries].sort((a, b) => a.popularity - b.popularity).slice(0, limit);
}
