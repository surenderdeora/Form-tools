import { eq, is, sql } from 'drizzle-orm';
import { getTableConfig, PgDialect, PgTable } from 'drizzle-orm/pg-core';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SLUG_PATTERN } from '@formtools/shared/routes';
import { SETTINGS_KEYS, SETTINGS_SCHEMAS } from '@formtools/shared/schemas/settings';
import { grantAppPrivileges, MIGRATIONS_FOLDER } from './migrate';
import { literalList, SLUG_PATTERN_SQL } from './schema/columns';
import * as schema from './schema/index';
import {
  auditLog,
  contactMessages,
  presets,
  redirects,
  sessions,
  settings,
  users,
  type PresetData,
} from './schema/index';
import { seedDefaults } from './seed';
import { asAppRole, createTestDatabase, databaseError, type TestDatabase } from './test-helpers';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});

afterAll(async () => {
  await t.client.close();
});

const presetData: PresetData = {
  name: { en: 'Example exam' },
  conductingBody: { en: 'Example board' },
  specs: [
    {
      kind: 'photo',
      formats: ['jpeg'],
      minKb: 20,
      maxKb: 50,
      widthPx: 200,
      heightPx: 230,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: null,
    },
  ],
  rejectionReasons: [],
  faqs: [],
};

async function insertUser(email: string, role: 'OWNER' | 'EDITOR' = 'EDITOR'): Promise<string> {
  const [row] = await t.db
    .insert(users)
    .values({ email, displayName: 'Test', role, passwordHash: '$argon2id$v=19$test' })
    .returning({ id: users.id });
  if (!row) throw new Error('insert returned no row');
  return row.id;
}

describe('migrations and seed', () => {
  it('seeds every settings section with values its schema accepts', async () => {
    const rows = await t.db.select().from(settings);
    expect(rows.map((row) => row.key).sort()).toEqual([...SETTINGS_KEYS].sort());
    for (const row of rows) {
      expect(SETTINGS_SCHEMAS[row.key].safeParse(row.value).success).toBe(true);
      expect(row.version).toBe(1);
    }
  });

  it('re-running migrations, grants and seed is a no-op that keeps admin edits', async () => {
    await t.db
      .update(settings)
      .set({ value: { siteName: 'Owner choice' }, version: 2 })
      .where(eq(settings.key, 'branding'));
    await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });
    await grantAppPrivileges(t.db, 'formtools_app');
    await seedDefaults(t.db);
    const [branding] = await t.db.select().from(settings).where(eq(settings.key, 'branding'));
    expect(branding?.value).toEqual({ siteName: 'Owner choice' });
    expect(branding?.version).toBe(2);
  });

  it('rejects unknown settings keys and non-object values', async () => {
    expect(
      await databaseError(() =>
        t.client.query(`insert into settings (key, value) values ('x', '{}')`),
      ),
    ).toContain('settings_key_check');
    expect(
      await databaseError(() =>
        t.client.query(`update settings set value = '[]' where key = 'legal'`),
      ),
    ).toContain('settings_value_check');
  });
});

describe('users and sessions', () => {
  it('treats emails case-insensitively and validates roles', async () => {
    await insertUser('Owner@Example.com', 'OWNER');
    expect(await databaseError(() => insertUser('owner@example.COM'))).toContain(
      'users_email_lower_key',
    );
    expect(
      await databaseError(() =>
        t.client.query(
          `insert into users (email, display_name, role, password_hash) values ('a@b.c', 'A', 'ROOT', 'x')`,
        ),
      ),
    ).toContain('users_role_check');
  });

  it('stores only hashed session tokens and cascades on user deletion', async () => {
    const userId = await insertUser('session@example.com');
    const hash = 'a'.repeat(64);
    await t.db.insert(sessions).values({
      id: hash,
      userId,
      csrfTokenHash: 'b'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(
      await databaseError(() =>
        t.db.insert(sessions).values({
          id: 'raw-token-value',
          userId,
          csrfTokenHash: 'b'.repeat(64),
          expiresAt: new Date(),
        }),
      ),
    ).toContain('sessions_id_check');
    await t.db.delete(users).where(eq(users.id, userId));
    expect(await t.db.select().from(sessions).where(eq(sessions.id, hash))).toEqual([]);
  });
});

describe('presets', () => {
  it('cannot be verified or published without an official source, date and verifier', async () => {
    await t.db.insert(presets).values({ slug: 'example-exam', kind: 'exam', data: presetData });
    expect(
      await databaseError(() =>
        t.db.update(presets).set({ status: 'VERIFIED' }).where(eq(presets.slug, 'example-exam')),
      ),
    ).toContain('presets_verification_check');

    await t.db
      .update(presets)
      .set({
        status: 'VERIFIED',
        sourceUrl: 'https://example.gov.in/notice.pdf',
        sourceTitle: 'Official notice',
        verifiedOn: '2026-12-01',
        verifiedBy: 'Editor',
      })
      .where(eq(presets.slug, 'example-exam'));

    expect(
      await databaseError(() =>
        t.db.update(presets).set({ status: 'PUBLISHED' }).where(eq(presets.slug, 'example-exam')),
      ),
    ).toContain('presets_published_at_check');

    const [published] = await t.db
      .update(presets)
      .set({ status: 'PUBLISHED', publishedAt: new Date() })
      .where(eq(presets.slug, 'example-exam'))
      .returning();
    expect(published?.verifiedOn).toBe('2026-12-01');
  });

  it('validates slugs, countries and source URLs', async () => {
    const base = { kind: 'passport' as const, data: presetData };
    expect(
      await databaseError(() => t.db.insert(presets).values({ ...base, slug: 'Bad Slug' })),
    ).toContain('presets_slug_check');
    expect(
      await databaseError(() =>
        t.db.insert(presets).values({ ...base, slug: 'in-passport', country: 'in' }),
      ),
    ).toContain('presets_country_check');
    expect(
      await databaseError(() =>
        t.db
          .insert(presets)
          .values({ ...base, slug: 'in-passport', sourceUrl: 'http://example.gov.in' }),
      ),
    ).toContain('presets_source_url_check');
  });
});

describe('redirects', () => {
  it('accepts internal permanent redirects', async () => {
    await t.db.insert(redirects).values({ fromPath: '/old-page', toPath: '/new-page' });
    await t.db.insert(redirects).values({ fromPath: '/gone', toPath: '/', statusCode: 308 });
  });

  it('rejects open redirects, loops and temporary codes', async () => {
    const attempt = (fromPath: string, toPath: string, statusCode = 301) =>
      databaseError(() => t.db.insert(redirects).values({ fromPath, toPath, statusCode }));
    expect(await attempt('/a', '//evil.example')).toContain('redirects_to_path_check');
    expect(await attempt('/a', 'https://evil.example')).toContain('redirects_to_path_check');
    expect(await attempt('/a', '/\\evil.example')).toContain('redirects_no_backslash_check');
    expect(await attempt('/same', '/same')).toContain('redirects_not_self_check');
    expect(await attempt('/a?x=1', '/b')).toContain('redirects_from_path_check');
    expect(await attempt('/a', '/b', 302)).toContain('redirects_status_code_check');
  });
});

describe('contact messages', () => {
  const message = {
    name: 'Asha',
    email: 'asha@example.com',
    message: 'Please delete my data.',
    locale: 'hi' as const,
  };

  it('requires a privacy request type exactly for privacy requests', async () => {
    await t.db
      .insert(contactMessages)
      .values({ ...message, category: 'privacy-request', privacyRequestType: 'delete' });
    expect(
      await databaseError(() =>
        t.db.insert(contactMessages).values({ ...message, category: 'privacy-request' }),
      ),
    ).toContain('contact_messages_privacy_type_check');
    expect(
      await databaseError(() =>
        t.db
          .insert(contactMessages)
          .values({ ...message, category: 'general', privacyRequestType: 'export' }),
      ),
    ).toContain('contact_messages_privacy_type_check');
  });
});

describe('application role (least privilege)', () => {
  it('can read and write rows', async () => {
    expect(
      await asAppRole(t.client, `update settings set version = version where key = 'seo'`),
    ).toBe('ok');
    expect(
      await asAppRole(
        t.client,
        `insert into audit_log (action, target_type) values ('settings.update', 'settings')`,
      ),
    ).toBe('ok');
  });

  it('cannot change the schema or read migration bookkeeping', async () => {
    expect(await asAppRole(t.client, 'create table attacker (id int)')).toContain(
      'permission denied',
    );
    expect(await asAppRole(t.client, 'drop table settings')).toContain('must be owner');
    expect(await asAppRole(t.client, 'truncate settings')).toContain('permission denied');
    expect(await asAppRole(t.client, 'select * from drizzle.__drizzle_migrations')).toContain(
      'permission denied',
    );
  });

  it('cannot rewrite audit or login history', async () => {
    await t.db.insert(auditLog).values({ action: 'users.create', targetType: 'user' });
    expect(await asAppRole(t.client, 'delete from audit_log')).toContain('permission denied');
    expect(await asAppRole(t.client, `update audit_log set action = 'x.y'`)).toContain(
      'permission denied',
    );
    expect(await asAppRole(t.client, 'delete from login_events')).toContain('permission denied');
  });

  it('refuses role names that could inject SQL', async () => {
    await expect(grantAppPrivileges(t.db, 'app"; drop table users; --')).rejects.toMatchObject({
      code: 'INTERNAL',
    });
  });
});

describe('schema contract', () => {
  const exported: unknown[] = Object.values(schema);
  const tables = exported.filter((value): value is PgTable => is(value, PgTable));
  const CASCADE = new Set([
    'sessions.user_id',
    'recovery_codes.user_id',
    'preset_revisions.preset_id',
  ]);

  it('committed migrations create exactly the tables and columns of the schema', async () => {
    const result = await t.client.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' order by table_name, column_name`,
    );
    const inDatabase = new Map<string, string[]>();
    for (const row of result.rows) {
      inDatabase.set(row.table_name, [...(inDatabase.get(row.table_name) ?? []), row.column_name]);
    }
    const inSchema = new Map(
      tables.map((table) => {
        const config = getTableConfig(table);
        return [config.name, config.columns.map((column) => column.name).sort()] as const;
      }),
    );
    expect(Object.fromEntries(inDatabase)).toEqual(Object.fromEntries(inSchema));
  });

  it('every foreign key targets an id with the intended delete rule', () => {
    let checked = 0;
    for (const table of tables) {
      const config = getTableConfig(table);
      for (const foreignKey of config.foreignKeys) {
        const reference = foreignKey.reference();
        const column = reference.columns[0]?.name ?? '';
        expect(reference.foreignColumns.map((foreign) => foreign.name)).toEqual(['id']);
        expect(['users', 'presets']).toContain(getTableConfig(reference.foreignTable).name);
        const expected = CASCADE.has(`${config.name}.${column}`) ? 'cascade' : 'set null';
        expect(foreignKey.onDelete, `${config.name}.${column}`).toBe(expected);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(15);
  });

  it('every updated_at column refreshes itself on update', async () => {
    for (const table of tables) {
      const column = getTableConfig(table).columns.find((each) => each.name === 'updated_at');
      if (column) expect(column.onUpdateFn?.(), getTableConfig(table).name).toBeInstanceOf(Date);
    }
    const [before] = await t.db.select().from(settings).where(eq(settings.key, 'limits'));
    await new Promise((resolve) => setTimeout(resolve, 5));
    const [after] = await t.db
      .update(settings)
      .set({ version: 1 })
      .where(eq(settings.key, 'limits'))
      .returning();
    expect(after?.updatedAt.getTime()).toBeGreaterThan(before?.updatedAt.getTime() ?? Infinity);
  });
});

describe('literalList', () => {
  it('renders safe constants and refuses anything else', () => {
    const rendered = new PgDialect().sqlToQuery(sql`x in (${literalList(['A', 'b-c', 301])})`);
    expect(rendered).toEqual({ sql: `x in ('A', 'b-c', 301)`, params: [] });
    expect(() => literalList([])).toThrow();
    expect(() => literalList(["x'; drop table users; --"])).toThrow();
    expect(() => literalList([1.5])).toThrow();
  });
});

describe('slug checks', () => {
  it('use the shared slug rule, written for PostgreSQL', () => {
    const { sql: pattern } = new PgDialect().sqlToQuery(sql`${SLUG_PATTERN_SQL}`);
    expect(pattern).toBe(`'${SLUG_PATTERN.source.replaceAll('(?:', '(')}'`);
  });
});
