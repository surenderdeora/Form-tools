import type { RequestHandler } from 'express';
import { API_ROUTES } from '@formtools/shared/routes';
import { publicSettingsSchema } from '@formtools/shared/schemas/settings';
import { defineRoute, type AnyRouteSpec } from '../../http/route';
import { createSettingsController } from './controller';
import type { SettingsService } from './service';

export function settingsRoutes(
  service: SettingsService,
  publicReadLimits: readonly RequestHandler[],
): AnyRouteSpec[] {
  const controller = createSettingsController(service);
  return [
    defineRoute({
      method: 'get',
      path: API_ROUTES.publicSettings,
      summary: 'Public site settings (safe subset: branding, legal, ads, SEO, limits, flags)',
      tags: ['public'],
      middleware: publicReadLimits,
      responses: { 200: { description: 'Public settings', schema: publicSettingsSchema } },
      handler: controller.getPublic,
    }),
  ];
}
