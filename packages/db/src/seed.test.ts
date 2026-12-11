import { asc, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCALES } from '@formtools/shared/i18n';
import { OFFICIAL_SOURCES } from '@formtools/shared/official-sources';
import type { LocalizedText } from '@formtools/shared/schemas/common';
import { missingVerificationFields, presetBaseSchema } from '@formtools/shared/schemas/presets';
import { presetRevisions, presets } from './schema/index';
import { SEED_REVISION_NOTE, seedDefaults, seedPresets } from './seed';
import { SEED_PRESETS, type SeedPreset } from './seed-presets';
import { createTestDatabase, type TestDatabase } from './test-helpers';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});

afterAll(async () => {
  await t.client.close();
});

const SEED_SLUGS = SEED_PRESETS.map((preset) => preset.slug);

function texts(preset: SeedPreset): LocalizedText[] {
  return [
    preset.name,
    preset.conductingBody,
    ...preset.specs.flatMap((spec) => (spec.notes === null ? [] : [spec.notes])),
    ...preset.rejectionReasons,
    ...preset.faqs.flatMap((faq) => [faq.question, faq.answer]),
  ];
}

describe('seeded presets', () => {
  it('are valid and cite an official source on the day it was read', () => {
    expect(new Set(SEED_SLUGS).size).toBe(SEED_PRESETS.length);
    const sources: readonly { url: string; checkedOn: string }[] = Object.values(OFFICIAL_SOURCES);
    for (const preset of SEED_PRESETS) {
      expect(presetBaseSchema.parse(preset), preset.slug).toEqual(preset);
      expect(missingVerificationFields(preset), preset.slug).toEqual([]);
      const source = sources.find((candidate) => candidate.url === preset.sourceUrl);
      expect(source?.checkedOn, preset.slug).toBe(preset.verifiedOn);
    }
  });

  it('are written in every locale', () => {
    for (const preset of SEED_PRESETS) {
      for (const text of texts(preset)) {
        for (const locale of LOCALES) expect(text[locale], preset.slug).toBeTruthy();
      }
    }
  });

  it('are stored VERIFIED with their first revision, and none is published', async () => {
    const rows = await t.db
      .select()
      .from(presets)
      .where(inArray(presets.slug, SEED_SLUGS))
      .orderBy(asc(presets.slug));
    expect(rows.map((row) => row.slug)).toEqual([...SEED_SLUGS].sort());
    for (const row of rows) {
      const seed = SEED_PRESETS.find((preset) => preset.slug === row.slug);
      expect(row).toMatchObject({
        status: 'VERIFIED',
        version: 1,
        publishedAt: null,
        sourceUrl: seed?.sourceUrl,
        verifiedOn: seed?.verifiedOn,
        verifiedBy: seed?.verifiedBy,
      });
      expect(row.data.specs).toEqual(seed?.specs);
      const revisions = await t.db
        .select()
        .from(presetRevisions)
        .where(eq(presetRevisions.presetId, row.id));
      expect(revisions).toHaveLength(1);
      expect(revisions[0]).toMatchObject({
        version: 1,
        status: 'VERIFIED',
        snapshot: seed,
        note: SEED_REVISION_NOTE,
      });
    }
  });

  it('never overwrite a preset an admin changed, and add only presets whose slug is free', async () => {
    const [first] = SEED_PRESETS;
    if (first === undefined) throw new Error('no seeded presets');
    const archivedAt = new Date('2026-12-11T00:00:00Z');
    await t.db
      .update(presets)
      .set({ status: 'ARCHIVED', archivedAt, version: 2 })
      .where(eq(presets.slug, first.slug));
    const revisionsBefore = await t.db.$count(presetRevisions);

    await seedDefaults(t.db);
    const added: SeedPreset = { ...first, slug: 'example-added-later' };
    await seedPresets(t.db, [first, added]);

    const [kept] = await t.db.select().from(presets).where(eq(presets.slug, first.slug));
    expect(kept).toMatchObject({ status: 'ARCHIVED', archivedAt, version: 2 });
    const [later] = await t.db.select().from(presets).where(eq(presets.slug, added.slug));
    expect(later).toMatchObject({ status: 'VERIFIED', version: 1 });
    expect(await t.db.$count(presetRevisions)).toBe(revisionsBefore + 1);
  });
});
