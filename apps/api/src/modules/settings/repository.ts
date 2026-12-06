/** Site settings rows (one JSON document per section). */
import type { Database } from '@formtools/db';
import { settings } from '@formtools/db/schema';
import type { SettingsKey } from '@formtools/shared/schemas/settings';

export interface SettingsRow {
  readonly key: SettingsKey;
  readonly value: unknown;
  readonly updatedAt: Date;
}

export interface SettingsRepository {
  listAll(): Promise<SettingsRow[]>;
}

export function createSettingsRepository(db: Database): SettingsRepository {
  return {
    async listAll() {
      return db
        .select({ key: settings.key, value: settings.value, updatedAt: settings.updatedAt })
        .from(settings);
    },
  };
}
