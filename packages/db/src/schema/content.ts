/** Editorial content: page overrides, presets with history, guides, redirects, media. */
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { MEDIA, MEDIA_PURPOSES, REDIRECT_STATUS_CODES } from '@formtools/shared/constants';
import type { Locale } from '@formtools/shared/i18n';
import {
  GUIDE_STATUSES,
  type SourceLink,
  type ToolContentOverride,
} from '@formtools/shared/schemas/content';
import { PRESET_KINDS, PRESET_STATUSES, type PresetInput } from '@formtools/shared/schemas/presets';
import { users } from './auth';
import { createdAt, literalList, primaryUuid, SLUG_PATTERN_SQL, TZ, updatedAt } from './columns';

/**
 * Admin overrides of tool/preset page copy per locale. Locales are validated in the API (not by
 * a CHECK constraint) so adding a locale needs only message and content files (AGENTS.md §1).
 */
export const contentOverrides = pgTable(
  'content_overrides',
  {
    pageSlug: text('page_slug').notNull(),
    locale: text('locale').$type<Locale>().notNull(),
    override: jsonb('override').$type<ToolContentOverride>().notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    primaryKey({ columns: [t.pageSlug, t.locale] }),
    check('content_overrides_page_slug_check', sql`${t.pageSlug} ~ ${SLUG_PATTERN_SQL}`),
  ],
);

/** Localized preset content kept as one JSON document (validated by `presetBaseSchema`). */
export type PresetData = Pick<
  PresetInput,
  'name' | 'conductingBody' | 'specs' | 'rejectionReasons' | 'faqs'
>;

/**
 * Exam / passport / visa presets. The verification CHECK makes it impossible to store a
 * VERIFIED or PUBLISHED preset without an official source, date and verifier (AGENTS.md §0.5).
 */
export const presets = pgTable(
  'presets',
  {
    id: primaryUuid(),
    slug: text('slug').notNull(),
    kind: text('kind', { enum: PRESET_KINDS }).notNull(),
    /** ISO 3166-1 alpha-2 (passport and visa presets). */
    country: text('country'),
    status: text('status', { enum: PRESET_STATUSES }).notNull().default('DRAFT'),
    data: jsonb('data').$type<PresetData>().notNull(),
    sourceUrl: text('source_url'),
    sourceTitle: text('source_title'),
    verifiedOn: date('verified_on', { mode: 'string' }),
    /** Verifier's name as recorded at verification time (kept if the account is deleted). */
    verifiedBy: text('verified_by'),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', TZ),
    archivedAt: timestamp('archived_at', TZ),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('presets_slug_key').on(t.slug),
    index('presets_status_kind_idx').on(t.status, t.kind),
    check('presets_slug_check', sql`${t.slug} ~ ${SLUG_PATTERN_SQL}`),
    check('presets_kind_check', sql`${t.kind} in (${literalList(PRESET_KINDS)})`),
    check('presets_status_check', sql`${t.status} in (${literalList(PRESET_STATUSES)})`),
    check('presets_country_check', sql`${t.country} is null or ${t.country} ~ '^[A-Z]{2}$'`),
    check(
      'presets_source_url_check',
      sql`${t.sourceUrl} is null or ${t.sourceUrl} like 'https://%'`,
    ),
    check(
      'presets_verification_check',
      sql`${t.status} not in ('VERIFIED', 'PUBLISHED') or (${t.sourceUrl} is not null and ${t.sourceTitle} is not null and ${t.verifiedOn} is not null and ${t.verifiedBy} is not null)`,
    ),
    check(
      'presets_published_at_check',
      sql`${t.status} <> 'PUBLISHED' or ${t.publishedAt} is not null`,
    ),
    check('presets_version_check', sql`${t.version} >= 1`),
  ],
);

/** Full snapshot of a preset at every saved version (history in the admin). */
export const presetRevisions = pgTable(
  'preset_revisions',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    presetId: uuid('preset_id')
      .notNull()
      .references(() => presets.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: text('status', { enum: PRESET_STATUSES }).notNull(),
    snapshot: jsonb('snapshot').$type<PresetInput>().notNull(),
    note: text('note'),
    changedBy: uuid('changed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('preset_revisions_preset_version_key').on(t.presetId, t.version),
    check('preset_revisions_status_check', sql`${t.status} in (${literalList(PRESET_STATUSES)})`),
  ],
);

/** Evergreen guides per locale (Markdown, sanitized when rendered). */
export const guides = pgTable(
  'guides',
  {
    id: primaryUuid(),
    slug: text('slug').notNull(),
    locale: text('locale').$type<Locale>().notNull(),
    status: text('status', { enum: GUIDE_STATUSES }).notNull().default('DRAFT'),
    title: text('title').notNull(),
    description: text('description').notNull(),
    h1: text('h1').notNull(),
    bodyMarkdown: text('body_markdown').notNull(),
    sources: jsonb('sources')
      .$type<SourceLink[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    lastReviewed: date('last_reviewed', { mode: 'string' }).notNull(),
    publishedAt: timestamp('published_at', TZ),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('guides_slug_locale_key').on(t.slug, t.locale),
    check('guides_slug_check', sql`${t.slug} ~ ${SLUG_PATTERN_SQL}`),
    check('guides_status_check', sql`${t.status} in (${literalList(GUIDE_STATUSES)})`),
    check('guides_sources_check', sql`jsonb_typeof(${t.sources}) = 'array'`),
  ],
);

/** Permanent redirects managed in the admin (internal paths only, never open redirects). */
export const redirects = pgTable(
  'redirects',
  {
    id: primaryUuid(),
    fromPath: text('from_path').notNull(),
    toPath: text('to_path').notNull(),
    statusCode: smallint('status_code').notNull().default(301),
    hits: bigint('hits', { mode: 'number' }).notNull().default(0),
    lastHitAt: timestamp('last_hit_at', TZ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('redirects_from_path_key').on(t.fromPath),
    check(
      'redirects_status_code_check',
      sql`${t.statusCode} in (${literalList(REDIRECT_STATUS_CODES)})`,
    ),
    check('redirects_from_path_check', sql`${t.fromPath} ~ '^/[^?#[:space:]]*$'`),
    // "/" or "/x…" where x is not "/" — rejects protocol-relative "//host" open redirects.
    check('redirects_to_path_check', sql`${t.toPath} ~ '^/([^/[:space:]][^[:space:]]*)?$'`),
    // Browsers treat "\" like "/", so "/\host" would also leave the site.
    check('redirects_no_backslash_check', sql`strpos(${t.fromPath} || ${t.toPath}, chr(92)) = 0`),
    check('redirects_not_self_check', sql`${t.fromPath} <> ${t.toPath}`),
    check('redirects_hits_check', sql`${t.hits} >= 0`),
  ],
);

/** Uploaded branding images (re-encoded with sharp; served from the media volume by Caddy). */
export const media = pgTable(
  'media',
  {
    id: primaryUuid(),
    /** SHA-256 (hex) of the stored, re-encoded bytes; also the file name stem. */
    sha256: text('sha256').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type', { enum: MEDIA.allowedMimeTypes }).notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    purpose: text('purpose', { enum: MEDIA_PURPOSES }).notNull(),
    createdAt: createdAt(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('media_sha256_key').on(t.sha256),
    uniqueIndex('media_file_name_key').on(t.fileName),
    check('media_sha256_check', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('media_file_name_check', sql`${t.fileName} ~ '^[0-9a-f]{16,64}\\.(png|jpg|webp)$'`),
    check('media_mime_type_check', sql`${t.mimeType} in (${literalList(MEDIA.allowedMimeTypes)})`),
    check('media_purpose_check', sql`${t.purpose} in (${literalList(MEDIA_PURPOSES)})`),
    check('media_dimensions_check', sql`${t.width} > 0 and ${t.height} > 0 and ${t.bytes} > 0`),
  ],
);
