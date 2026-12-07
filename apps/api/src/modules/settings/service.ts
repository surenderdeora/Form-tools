/**
 * Site settings. `getPublic` builds the safe subset served to the web app (cached in Valkey);
 * stored sections that no longer validate fall back to defaults and are reported in the log.
 */
import type { z } from 'zod';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@formtools/shared/cache-keys';
import {
  adsSettingsWithTxtSchema,
  analyticsSettingsSchema,
  brandingSettingsSchema,
  generalSettingsSchema,
  INTEGRATION_SECRET_NAMES,
  integrationsSettingsSchema,
  legalSettingsSchema,
  limitsSettingsSchema,
  publicSettingsSchema,
  seoSettingsSchema,
  type PublicSettings,
  type SettingsKey,
} from '@formtools/shared/schemas/settings';
import type { Logger } from '@formtools/shared/server/logger';
import type { JsonCache } from '../../infra/cache';
import type { IntegrationSecretsService } from '../integrations/service';
import type { PresetsRepository } from '../presets/repository';
import type { SettingsRepository, SettingsRow } from './repository';

export interface SettingsService {
  getPublic(): Promise<PublicSettings>;
  invalidate(): Promise<void>;
}

export function createSettingsService(deps: {
  readonly repository: SettingsRepository;
  readonly presets: PresetsRepository;
  readonly secrets: IntegrationSecretsService;
  readonly cache: JsonCache;
  readonly logger: Logger;
}): SettingsService {
  function reader(rows: readonly SettingsRow[]) {
    const values = new Map(rows.map((row) => [row.key, row.value]));
    return <T>(key: SettingsKey, schema: z.ZodType<T>): T => {
      const parsed = schema.safeParse(values.get(key) ?? {});
      if (parsed.success) return parsed.data;
      deps.logger.error(
        { key, issues: parsed.error.issues.map((issue) => issue.path.join('.')) },
        'stored settings section is invalid; serving defaults',
      );
      return schema.parse({});
    };
  }

  async function build(): Promise<PublicSettings> {
    const rows = await deps.repository.listAll();
    const read = reader(rows);
    const general = read('general', generalSettingsSchema);
    const analytics = read('analytics', analyticsSettingsSchema);
    const integrations = read('integrations', integrationsSettingsSchema);
    const siteKey = integrations.turnstile.siteKey;
    // Turnstile is "configured" only when the server can verify tokens, i.e. both keys exist.
    const turnstileReady =
      siteKey !== null &&
      (await deps.secrets.get(INTEGRATION_SECRET_NAMES.turnstileSecretKey)) !== null;
    const updatedAt = rows.reduce((latest, row) => Math.max(latest, row.updatedAt.getTime()), 0);
    return publicSettingsSchema.parse({
      branding: read('branding', brandingSettingsSchema),
      legal: read('legal', legalSettingsSchema),
      ads: read('ads', adsSettingsWithTxtSchema),
      analyticsMode: analytics.mode,
      analyticsRetentionDays: analytics.rawRetentionDays,
      seo: read('seo', seoSettingsSchema),
      maintenance: general.maintenance,
      features: general.features,
      limits: read('limits', limitsSettingsSchema),
      turnstileSiteKey: turnstileReady ? siteKey : null,
      hasPublishedPassportPresets: await deps.presets.hasPublished('passport'),
      updatedAt: new Date(updatedAt).toISOString(),
    });
  }

  return {
    async getPublic() {
      const cached = await deps.cache.get(CACHE_KEYS.publicSettings, publicSettingsSchema);
      if (cached !== null) return cached;
      const fresh = await build();
      await deps.cache.set(CACHE_KEYS.publicSettings, fresh, CACHE_TTL_SECONDS.publicSettings);
      return fresh;
    },

    async invalidate() {
      await deps.cache.delete(CACHE_KEYS.publicSettings);
    },
  };
}
