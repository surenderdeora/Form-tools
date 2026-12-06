import type { RequestHandler } from 'express';
import { API_ROUTES } from '@formtools/shared/routes';
import { publicPresetsResponseSchema } from '@formtools/shared/schemas/presets';
import { defineRoute, type AnyRouteSpec } from '../../http/route';
import { createPresetsController } from './controller';
import type { PresetsService } from './service';

export function presetsRoutes(
  service: PresetsService,
  publicReadLimits: readonly RequestHandler[],
): AnyRouteSpec[] {
  const controller = createPresetsController(service);
  return [
    defineRoute({
      method: 'get',
      path: API_ROUTES.publicPresets,
      summary: 'Published exam, passport and visa presets with their official sources',
      tags: ['public'],
      middleware: publicReadLimits,
      responses: {
        200: { description: 'Published presets', schema: publicPresetsResponseSchema },
      },
      handler: controller.listPublic,
    }),
  ];
}
