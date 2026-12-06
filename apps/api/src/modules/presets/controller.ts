import type { HandlerInput } from '../../http/route';
import { PUBLIC_CACHE_CONTROL } from '../public-cache';
import type { PresetsService } from './service';

export function createPresetsController(service: PresetsService) {
  return {
    listPublic: async ({ res }: HandlerInput<undefined, undefined, undefined>): Promise<void> => {
      const presets = await service.listPublic();
      res.setHeader('Cache-Control', PUBLIC_CACHE_CONTROL);
      res.json({ presets });
    },
  };
}
