import { z } from 'zod';
import { LOCALES } from '../i18n/index';

export const CONTACT_CATEGORIES = [
  'general',
  'tool-problem',
  'tool-request',
  'content-correction',
  'privacy-request',
  'business',
] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

export const PRIVACY_REQUEST_TYPES = ['access', 'export', 'delete', 'correct', 'other'] as const;

/** `POST /v1/contact` body. `website` is a honeypot that must stay empty. */
export const contactRequestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  category: z.enum(CONTACT_CATEGORIES),
  privacyRequestType: z.enum(PRIVACY_REQUEST_TYPES).optional(),
  message: z.string().trim().min(10).max(5000),
  locale: z.enum(LOCALES),
  website: z.string().max(0).optional(),
  turnstileToken: z.string().max(4096).optional(),
});
export type ContactRequest = z.infer<typeof contactRequestSchema>;

export const contactResponseSchema = z.object({ ok: z.literal(true) });
