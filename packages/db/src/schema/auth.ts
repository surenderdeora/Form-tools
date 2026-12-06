/** Admin accounts, sessions, second factors and login history (AGENTS.md §12). */
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { LOGIN_OUTCOMES, ROLES } from '@formtools/shared/constants';
import { createdAt, literalList, primaryUuid, TZ, updatedAt } from './columns';

export const users = pgTable(
  'users',
  {
    id: primaryUuid(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role', { enum: ROLES }).notNull(),
    /** argon2id hash (PHC string). */
    passwordHash: text('password_hash').notNull(),
    /** TOTP secret encrypted with the active ENCRYPTION_KEYS key; null until enrolment starts. */
    totpSecretEnc: text('totp_secret_enc'),
    /** Set once the user confirmed a TOTP code. Admin access requires it (2FA is mandatory). */
    totpConfirmedAt: timestamp('totp_confirmed_at', TZ),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', TZ),
    lastLoginAt: timestamp('last_login_at', TZ),
    passwordChangedAt: timestamp('password_changed_at', TZ).notNull().defaultNow(),
    disabledAt: timestamp('disabled_at', TZ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_lower_key').on(sql`lower(${t.email})`),
    check('users_role_check', sql`${t.role} in (${literalList(ROLES)})`),
    check('users_email_check', sql`position('@' in ${t.email}) > 1`),
    check('users_failed_login_count_check', sql`${t.failedLoginCount} >= 0`),
  ],
);

/** One-time recovery codes; only hashes are stored. */
export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    id: primaryUuid(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', TZ),
    createdAt: createdAt(),
  },
  (t) => [
    index('recovery_codes_user_id_idx').on(t.userId),
    uniqueIndex('recovery_codes_code_hash_key').on(t.codeHash),
  ],
);

/** Server-side admin sessions. The raw token exists only in the `__Host-` cookie. */
export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 (hex) of the session token. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 (hex) of the CSRF token bound to this session. */
    csrfTokenHash: text('csrf_token_hash').notNull(),
    /** Set once the second factor was verified for this session. */
    mfaVerifiedAt: timestamp('mfa_verified_at', TZ),
    createdAt: createdAt(),
    lastSeenAt: timestamp('last_seen_at', TZ).notNull().defaultNow(),
    /** Absolute expiry; idle expiry is derived from `last_seen_at`. */
    expiresAt: timestamp('expires_at', TZ).notNull(),
    revokedAt: timestamp('revoked_at', TZ),
    /** Truncated client address (IPv4 /24, IPv6 /48): enough to spot anomalies, not a full IP. */
    ipPrefix: text('ip_prefix'),
    country: text('country'),
    userAgent: text('user_agent'),
  },
  (t) => [
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
    check('sessions_id_check', sql`${t.id} ~ '^[0-9a-f]{64}$'`),
    check('sessions_csrf_token_hash_check', sql`${t.csrfTokenHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** Login history shown in admin Users & security (append-only for the app role). */
export const loginEvents = pgTable(
  'login_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    outcome: text('outcome', { enum: LOGIN_OUTCOMES }).notNull(),
    ipPrefix: text('ip_prefix'),
    country: text('country'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [
    index('login_events_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('login_events_created_idx').on(t.createdAt.desc()),
    check('login_events_outcome_check', sql`${t.outcome} in (${literalList(LOGIN_OUTCOMES)})`),
  ],
);
