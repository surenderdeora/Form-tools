/**
 * Public presets: PUBLISHED rows only, each re-validated against the public schema before it is
 * served — a row that would not pass (e.g. missing its official source) is withheld and logged,
 * never published (AGENTS.md §0.5: never publish unverified facts).
 */
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@formtools/shared/cache-keys';
import {
  publicPresetSchema,
  publicPresetsResponseSchema,
  type PublicPreset,
} from '@formtools/shared/schemas/presets';
import type { Logger } from '@formtools/shared/server/logger';
import type { JsonCache } from '../../infra/cache';
import type { PresetsRepository, PublishedPresetRow } from './repository';

export interface PresetsService {
  listPublic(): Promise<PublicPreset[]>;
  invalidate(): Promise<void>;
}

function toPublic(row: PublishedPresetRow): unknown {
  return {
    slug: row.slug,
    kind: row.kind,
    country: row.country,
    name: row.data.name,
    conductingBody: row.data.conductingBody,
    specs: row.data.specs,
    rejectionReasons: row.data.rejectionReasons,
    faqs: row.data.faqs,
    sourceUrl: row.sourceUrl,
    sourceTitle: row.sourceTitle,
    verifiedOn: row.verifiedOn,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function createPresetsService(deps: {
  readonly repository: PresetsRepository;
  readonly cache: JsonCache;
  readonly logger: Logger;
}): PresetsService {
  return {
    async listPublic() {
      const cached = await deps.cache.get(CACHE_KEYS.publicPresets, publicPresetsResponseSchema);
      if (cached !== null) return cached.presets;
      const rows = await deps.repository.listPublished();
      const result: PublicPreset[] = [];
      for (const row of rows) {
        const parsed = publicPresetSchema.safeParse(toPublic(row));
        if (parsed.success) {
          result.push(parsed.data);
        } else {
          deps.logger.error(
            { slug: row.slug, issues: parsed.error.issues.map((issue) => issue.path.join('.')) },
            'published preset failed validation and is withheld',
          );
        }
      }
      await deps.cache.set(
        CACHE_KEYS.publicPresets,
        { presets: result },
        CACHE_TTL_SECONDS.publicPresets,
      );
      return result;
    },

    async invalidate() {
      await deps.cache.delete(CACHE_KEYS.publicPresets);
    },
  };
}
