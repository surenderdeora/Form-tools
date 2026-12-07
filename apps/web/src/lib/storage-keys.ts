/**
 * Browser storage keys used by the public site. Only functional preferences the visitor sets
 * themselves are stored, never identifiers (AGENTS.md §11).
 */
export const STORAGE_KEYS = {
  theme: 'theme',
  languageSuggestionDismissed: 'language-suggestion-dismissed',
} as const;
