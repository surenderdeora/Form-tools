/** Contact form inbox, including privacy requests (AGENTS.md §5, §12). */
import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Locale } from '@formtools/shared/i18n';
import {
  CONTACT_CATEGORIES,
  CONTACT_STATUSES,
  PRIVACY_REQUEST_TYPES,
} from '@formtools/shared/schemas/contact';
import { users } from './auth';
import { createdAt, literalList, primaryUuid, TZ, updatedAt } from './columns';

/**
 * Messages sent through `/contact`. Only what the visitor typed is stored (no IP address);
 * the privacy policy discloses this and the admin can export or delete messages on request.
 */
export const contactMessages = pgTable(
  'contact_messages',
  {
    id: primaryUuid(),
    category: text('category', { enum: CONTACT_CATEGORIES }).notNull(),
    privacyRequestType: text('privacy_request_type', { enum: PRIVACY_REQUEST_TYPES }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    message: text('message').notNull(),
    locale: text('locale').$type<Locale>().notNull(),
    status: text('status', { enum: CONTACT_STATUSES }).notNull().default('NEW'),
    /** Country from the CDN header, for spam triage only. */
    country: text('country'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    handledAt: timestamp('handled_at', TZ),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('contact_messages_status_created_idx').on(t.status, t.createdAt.desc()),
    check(
      'contact_messages_category_check',
      sql`${t.category} in (${literalList(CONTACT_CATEGORIES)})`,
    ),
    check('contact_messages_status_check', sql`${t.status} in (${literalList(CONTACT_STATUSES)})`),
    check(
      'contact_messages_privacy_type_check',
      sql`(${t.category} = 'privacy-request') = (${t.privacyRequestType} is not null) and (${t.privacyRequestType} is null or ${t.privacyRequestType} in (${literalList(PRIVACY_REQUEST_TYPES)}))`,
    ),
  ],
);
