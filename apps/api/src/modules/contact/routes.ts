import type { RequestHandler } from 'express';
import { API_ROUTES } from '@formtools/shared/routes';
import { contactRequestSchema, contactResponseSchema } from '@formtools/shared/schemas/contact';
import { defineRoute, type AnyRouteSpec } from '../../http/route';
import { createContactController } from './controller';
import type { ContactService } from './service';

export function contactRoutes(
  service: ContactService,
  limits: readonly RequestHandler[],
): AnyRouteSpec[] {
  const controller = createContactController(service);
  return [
    defineRoute({
      method: 'post',
      path: API_ROUTES.contact,
      summary: 'Send a message (including privacy requests) to the site owner',
      tags: ['public'],
      middleware: limits,
      request: { body: contactRequestSchema },
      responses: { 201: { description: 'Message received', schema: contactResponseSchema } },
      handler: controller.submit,
    }),
  ];
}
