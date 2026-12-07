import type { Locale } from '@formtools/shared/i18n';
import { LEGAL_EN } from './en';
import { LEGAL_HI } from './hi';
import type { LegalContent, LegalDocument, LegalDocumentId, LegalFacts } from './types';

export { legalFactsFrom } from './facts';
export { LEGAL_DOCUMENT_IDS } from './types';
export type { Block, Inline, LegalDocument, LegalDocumentId, LegalFacts } from './types';

/** One content module per locale; a new locale without one is a type error. */
export const LEGAL_CONTENT: Readonly<Record<Locale, LegalContent>> = { en: LEGAL_EN, hi: LEGAL_HI };

export function legalDocument(
  locale: Locale,
  id: LegalDocumentId,
  facts: LegalFacts,
): LegalDocument {
  return LEGAL_CONTENT[locale][id](facts);
}
