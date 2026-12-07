import { z } from 'zod';
import {
  CONTACT_CATEGORIES,
  CONTACT_LIMITS,
  PRIVACY_REQUEST_CATEGORY,
  PRIVACY_REQUEST_TYPES,
} from '../contact';
import { LOCALES } from '../i18n/index';

export {
  CONTACT_CATEGORIES,
  CONTACT_STATUSES,
  PRIVACY_REQUEST_TYPES,
  type ContactCategory,
  type ContactStatus,
  type PrivacyRequestType,
} from '../contact';

/**
 * `POST /v1/contact` body. `website` is a hidden honeypot field: humans never fill it, so a
 * filled value is accepted with the normal response but silently discarded (bots learn nothing).
 */
export const contactRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(CONTACT_LIMITS.nameMax),
    email: z.email().max(CONTACT_LIMITS.emailMax),
    category: z.enum(CONTACT_CATEGORIES),
    privacyRequestType: z.enum(PRIVACY_REQUEST_TYPES).optional(),
    message: z.string().trim().min(CONTACT_LIMITS.messageMin).max(CONTACT_LIMITS.messageMax),
    locale: z.enum(LOCALES),
    website: z.string().max(CONTACT_LIMITS.honeypotMax).optional(),
    turnstileToken: z.string().max(CONTACT_LIMITS.turnstileTokenMax).optional(),
  })
  .refine(
    (value) =>
      (value.category === PRIVACY_REQUEST_CATEGORY) === (value.privacyRequestType !== undefined),
    {
      error: 'choose the type of privacy request (only for privacy requests)',
      path: ['privacyRequestType'],
    },
  );
export type ContactRequest = z.infer<typeof contactRequestSchema>;

export const contactResponseSchema = z.object({ ok: z.literal(true) });
