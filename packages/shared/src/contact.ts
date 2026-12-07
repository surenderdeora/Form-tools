/**
 * Contact form vocabulary and limits (AGENTS.md §5, §13). Free of runtime dependencies, so the
 * browser form can use them without bundling the validation library; `schemas/contact.ts` builds
 * the API schema from the same values.
 */

export const CONTACT_CATEGORIES = [
  'general',
  'tool-problem',
  'tool-request',
  'content-correction',
  'privacy-request',
  'business',
] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

/** The category whose messages need a privacy request type (and only that one). */
export const PRIVACY_REQUEST_CATEGORY = 'privacy-request' satisfies ContactCategory;

export const PRIVACY_REQUEST_TYPES = ['access', 'export', 'delete', 'correct', 'other'] as const;
export type PrivacyRequestType = (typeof PRIVACY_REQUEST_TYPES)[number];

/** Inbox workflow for contact messages in the admin. */
export const CONTACT_STATUSES = ['NEW', 'OPEN', 'CLOSED', 'SPAM'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

/** Field lengths, checked by the browser form and enforced by the API. */
export const CONTACT_LIMITS = {
  nameMax: 100,
  emailMax: 254,
  messageMin: 10,
  messageMax: 5000,
  honeypotMax: 500,
  turnstileTokenMax: 4096,
} as const;
