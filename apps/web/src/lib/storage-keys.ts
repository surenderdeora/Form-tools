/**
 * Browser storage keys used by the public site. Only functional preferences the visitor sets
 * themselves are stored, never identifiers (AGENTS.md §11).
 */
export const STORAGE_KEYS = {
  theme: 'theme',
  languageSuggestionDismissed: 'language-suggestion-dismissed',
  /**
   * Random returning-visitor ID, only in the optional anonymous-ID analytics mode and never for
   * EEA/UK/Swiss visitors or with Global Privacy Control (AGENTS.md §11; listed in the cookie
   * policy).
   */
  analyticsVisitorId: 'visitor-id',
} as const;
