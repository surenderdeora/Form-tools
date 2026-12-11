/**
 * Idempotent seed: inserts missing rows only and never overwrites anything an admin changed.
 * Runs after every migration. Presets come only from officially verified sources
 * (`seed-presets.ts`); presets are archived, never deleted, so a seeded one is inserted once.
 */
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { SETTINGS_KEYS, SETTINGS_SCHEMAS } from '@formtools/shared/schemas/settings';
import { presetRevisions, presets, settings } from './schema/index';
import { SEED_PRESETS, type SeedPreset } from './seed-presets';

type AnyPgDatabase = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** The note of the first revision of every seeded preset. */
export const SEED_REVISION_NOTE = 'Seeded from the official notice';

/** Default value of every settings section (each schema fills its own defaults). */
export function defaultSettingsRows(): { key: (typeof SETTINGS_KEYS)[number]; value: object }[] {
  return SETTINGS_KEYS.map((key) => ({ key, value: SETTINGS_SCHEMAS[key].parse({}) }));
}

function presetRow(preset: SeedPreset): typeof presets.$inferInsert {
  return {
    slug: preset.slug,
    kind: preset.kind,
    country: preset.country,
    status: 'VERIFIED',
    data: {
      name: preset.name,
      conductingBody: preset.conductingBody,
      specs: preset.specs,
      rejectionReasons: preset.rejectionReasons,
      faqs: preset.faqs,
    },
    sourceUrl: preset.sourceUrl,
    sourceTitle: preset.sourceTitle,
    verifiedOn: preset.verifiedOn,
    verifiedBy: preset.verifiedBy,
  };
}

/**
 * Inserts each seeded preset whose slug is free, with its first revision; a slug already taken
 * (the seed ran before, or an admin made that preset) is left exactly as it is.
 */
export async function seedPresets(
  db: AnyPgDatabase,
  seeds: readonly SeedPreset[] = SEED_PRESETS,
): Promise<void> {
  await db.transaction(async (tx) => {
    for (const seed of seeds) {
      const [inserted] = await tx
        .insert(presets)
        .values(presetRow(seed))
        .onConflictDoNothing({ target: presets.slug })
        .returning({ id: presets.id });
      if (inserted === undefined) continue;
      await tx.insert(presetRevisions).values({
        presetId: inserted.id,
        version: 1,
        status: 'VERIFIED',
        snapshot: seed,
        note: SEED_REVISION_NOTE,
      });
    }
  });
}

export async function seedDefaults(db: AnyPgDatabase): Promise<void> {
  await db.insert(settings).values(defaultSettingsRows()).onConflictDoNothing();
  await seedPresets(db);
}
