/** Exam / passport / visa presets. Public reads only ever see PUBLISHED rows. */
import { asc, eq } from 'drizzle-orm';
import type { Database } from '@formtools/db';
import { presets, type PresetData } from '@formtools/db/schema';
import { PRESET_CHOICES } from '@formtools/shared/constants';
import type { PresetKind } from '@formtools/shared/schemas/presets';

export interface PublishedPresetRow {
  readonly slug: string;
  readonly kind: PresetKind;
  readonly country: string | null;
  readonly data: PresetData;
  readonly sourceUrl: string | null;
  readonly sourceTitle: string | null;
  readonly verifiedOn: string | null;
  readonly updatedAt: Date;
}

export interface PresetsRepository {
  listPublished(): Promise<PublishedPresetRow[]>;
  /** Kind and slug of every PUBLISHED preset, for the public settings (ADR-0071). */
  listPublishedSlugs(): Promise<{ kind: PresetKind; slug: string }[]>;
}

export function createPresetsRepository(db: Database): PresetsRepository {
  return {
    async listPublished() {
      return db
        .select({
          slug: presets.slug,
          kind: presets.kind,
          country: presets.country,
          data: presets.data,
          sourceUrl: presets.sourceUrl,
          sourceTitle: presets.sourceTitle,
          verifiedOn: presets.verifiedOn,
          updatedAt: presets.updatedAt,
        })
        .from(presets)
        .where(eq(presets.status, 'PUBLISHED'))
        .orderBy(asc(presets.slug));
    },

    async listPublishedSlugs() {
      return db
        .select({ kind: presets.kind, slug: presets.slug })
        .from(presets)
        .where(eq(presets.status, 'PUBLISHED'))
        .orderBy(asc(presets.slug))
        .limit(PRESET_CHOICES.maxPublished);
    },
  };
}
