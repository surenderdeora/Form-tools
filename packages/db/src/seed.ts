/**
 * Idempotent seed: inserts missing rows only and never overwrites anything an admin changed.
 * Runs after every migration. Presets are seeded only from officially verified sources (P5).
 */
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { SETTINGS_KEYS, SETTINGS_SCHEMAS } from '@formtools/shared/schemas/settings';
import { settings } from './schema/index';

type AnyPgDatabase = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** Default value of every settings section (each schema fills its own defaults). */
export function defaultSettingsRows(): { key: (typeof SETTINGS_KEYS)[number]; value: object }[] {
  return SETTINGS_KEYS.map((key) => ({ key, value: SETTINGS_SCHEMAS[key].parse({}) }));
}

export async function seedDefaults(db: AnyPgDatabase): Promise<void> {
  await db.insert(settings).values(defaultSettingsRows()).onConflictDoNothing();
}
