/**
 * Contact form contract between the contact page (server) and the browser form: the fields the
 * form validates and the texts the page passes down, so the browser never loads the catalogs.
 */
import type { ContactCategory, PrivacyRequestType } from '@formtools/shared/contact';
import type { ErrorCode } from '@formtools/shared/errors';

/** Fields with their own error message, in form order (the API reports them as `body.<field>`). */
export const CONTACT_FORM_FIELDS = ['name', 'email', 'privacyRequestType', 'message'] as const;
export type ContactFormField = (typeof CONTACT_FORM_FIELDS)[number];

/** Errors the form explains with their own message; any other code is shown as INTERNAL. */
export const CONTACT_FORM_ERRORS = [
  'VALIDATION_FAILED',
  'BAD_REQUEST',
  'TURNSTILE_FAILED',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'MAINTENANCE',
  'DEPENDENCY_UNAVAILABLE',
  'UPSTREAM_FAILED',
  'UPSTREAM_TIMEOUT',
  'INTERNAL',
] as const satisfies readonly ErrorCode[];
export type ContactFormError = (typeof CONTACT_FORM_ERRORS)[number];

/** Longest wait for the API before the form reports it as unavailable. */
export const CONTACT_REQUEST_TIMEOUT_MS = 15_000;

export interface ContactFormLabels {
  readonly allRequired: string;
  readonly name: string;
  readonly email: string;
  readonly emailHint: string;
  readonly category: string;
  readonly privacyType: string;
  readonly choose: string;
  readonly message: string;
  readonly messageHint: string;
  readonly honeypot: string;
  readonly submit: string;
  readonly sending: string;
  readonly successTitle: string;
  readonly successBody: string;
  readonly sendAnother: string;
  readonly errorTitle: string;
  readonly securityCheck: string;
  /** Shown when the API answers that the form is switched off. */
  readonly unavailable: string;
  readonly categories: readonly { readonly value: ContactCategory; readonly label: string }[];
  readonly privacyTypes: readonly { readonly value: PrivacyRequestType; readonly label: string }[];
  readonly validation: Readonly<Record<ContactFormField, string>>;
  readonly errors: readonly { readonly code: ContactFormError; readonly message: string }[];
}
