/** Exam / passport / visa presets. Public reads only ever see PUBLISHED rows. */
import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '@formtools/db';
import { presets, type PresetData } from '@formtools/db/schema';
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
  hasPublished(kind: PresetKind): Promise<boolean>;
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

    async hasPublished(kind) {
      const rows = await db
        .select({ slug: presets.slug })
        .from(presets)
        .where(and(eq(presets.status, 'PUBLISHED'), eq(presets.kind, kind)))
        .limit(1);
      return rows.length > 0;
    },
  };
}
