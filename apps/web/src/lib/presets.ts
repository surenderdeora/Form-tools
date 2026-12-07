import { cache } from 'react';
import { API_ROUTES } from '@formtools/shared/routes';
import {
  publicPresetsResponseSchema,
  type PresetKind,
  type PublicPreset,
} from '@formtools/shared/schemas/presets';
import { fetchPublic } from './api';

/** PUBLISHED exam, passport and visa presets (only verified specs are ever public). */
export const getPublishedPresets = cache(
  async (): Promise<readonly PublicPreset[]> =>
    (
      await fetchPublic(API_ROUTES.publicPresets, 'presets', publicPresetsResponseSchema, () => ({
        presets: [],
      }))
    ).presets,
);

export async function publishedPresetsOf(
  kinds: readonly PresetKind[],
): Promise<readonly PublicPreset[]> {
  return (await getPublishedPresets()).filter((preset) => kinds.includes(preset.kind));
}
