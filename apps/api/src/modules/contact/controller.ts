import type { ContactRequest } from '@formtools/shared/schemas/contact';
import { requestContext } from '../../http/context';
import type { HandlerInput } from '../../http/route';
import type { ContactService } from './service';

export function createContactController(service: ContactService) {
  return {
    submit: async ({
      req,
      res,
      body,
    }: HandlerInput<ContactRequest, undefined, undefined>): Promise<void> => {
      await service.submit(body, requestContext(req));
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({ ok: true });
    },
  };
}
