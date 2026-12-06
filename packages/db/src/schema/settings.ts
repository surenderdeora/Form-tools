/** Site settings (one JSON document per section), encrypted integration secrets, audit log. */
import { sql } from 'drizzle-orm';
import { bigint, check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { SETTINGS_KEYS } from '@formtools/shared/schemas/settings';
import { users } from './auth';
import { createdAt, literalList, updatedAt } from './columns';

/**
 * Each row holds one settings section validated by `SETTINGS_SCHEMAS[key]` in the API.
 * `version` enables optimistic concurrency between admins editing at the same time.
 */
export const settings = pgTable(
  'settings',
  {
    key: text('key', { enum: SETTINGS_KEYS }).primaryKey(),
    value: jsonb('value').notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('settings_key_check', sql`${t.key} in (${literalList(SETTINGS_KEYS)})`),
    check('settings_version_check', sql`${t.version} >= 1`),
    check('settings_value_check', sql`jsonb_typeof(${t.value}) = 'object'`),
  ],
);

/**
 * Integration credentials (Turnstile secret, SMTP/Telegram, Cloudflare token, OAuth refresh
 * tokens). Values are AES-256-GCM ciphertext; `key_id` names the ENCRYPTION_KEYS entry used,
 * so keys can rotate without downtime. Never exposed by public endpoints.
 */
export const integrationSecrets = pgTable(
  'integration_secrets',
  {
    name: text('name').primaryKey(),
    keyId: text('key_id').notNull(),
    ciphertext: text('ciphertext').notNull(),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [check('integration_secrets_name_check', sql`${t.name} ~ '^[a-z][a-z0-9_.-]{1,62}$'`)],
);

/** Every admin mutation (append-only for the app role; secrets are redacted before writing). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    changes: jsonb('changes'),
    requestId: text('request_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_created_idx').on(t.createdAt.desc()),
    index('audit_log_actor_created_idx').on(t.actorUserId, t.createdAt.desc()),
    index('audit_log_target_idx').on(t.targetType, t.targetId),
    check('audit_log_action_check', sql`${t.action} ~ '^[a-z][a-z0-9_.-]{1,62}$'`),
  ],
);
