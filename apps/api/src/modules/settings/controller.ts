import type { HandlerInput } from '../../http/route';
import { PUBLIC_CACHE_CONTROL } from '../public-cache';
import type { SettingsService } from './service';

export function createSettingsController(service: SettingsService) {
  return {
    getPublic: async ({ res }: HandlerInput<undefined, undefined, undefined>): Promise<void> => {
      const settings = await service.getPublic();
      res.setHeader('Cache-Control', PUBLIC_CACHE_CONTROL);
      res.json(settings);
    },
  };
}
