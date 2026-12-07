import { cache } from 'react';
import { API_ROUTES } from '@formtools/shared/routes';
import {
  defaultPublicSettings,
  publicSettingsSchema,
  type PublicSettings,
} from '@formtools/shared/schemas/settings';
import { fetchPublic } from './api';

/** Public settings for this render (deduplicated per request). */
export const getPublicSettings = cache((): Promise<PublicSettings> =>
  fetchPublic(API_ROUTES.publicSettings, 'settings', publicSettingsSchema, defaultPublicSettings),
);
