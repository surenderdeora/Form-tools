/**
 * Contact form (AGENTS.md §5, §13): honeypot, Turnstile when configured, rate limits (in the
 * route), then the message is stored for the admin inbox.
 */
import { AppError } from '@formtools/shared/errors';
import { resolveFeatureFlags } from '@formtools/shared/feature-flags';
import type { ContactRequest } from '@formtools/shared/schemas/contact';
import { INTEGRATION_SECRET_NAMES } from '@formtools/shared/schemas/settings';
import type { Logger } from '@formtools/shared/server/logger';
import type { RequestContext } from '../../http/context';
import type { IntegrationSecretsService } from '../integrations/service';
import type { SettingsService } from '../settings/service';
import type { ContactRepository } from './repository';
import { TURNSTILE_TOKEN_MAX_LENGTH, type TurnstileClient } from './turnstile';

export interface ContactService {
  submit(input: ContactRequest, context: RequestContext): Promise<void>;
}

export interface ContactServiceDeps {
  readonly repository: ContactRepository;
  readonly settings: SettingsService;
  readonly secrets: IntegrationSecretsService;
  readonly turnstile: TurnstileClient;
  readonly logger: Logger;
  /**
   * Hostname Turnstile must report (the site's own). Null skips the check — only outside
   * production, where Cloudflare's test keys always report "example.com".
   */
  readonly expectedHostname: string | null;
}

export function createContactService(deps: ContactServiceDeps): ContactService {
  async function verifyTurnstile(token: string | undefined, context: RequestContext) {
    const secret = await deps.secrets.get(INTEGRATION_SECRET_NAMES.turnstileSecretKey);
    if (secret === null) return;
    if (token === undefined || token === '' || token.length > TURNSTILE_TOKEN_MAX_LENGTH) {
      throw new AppError('TURNSTILE_FAILED', { reason: 'missing-token' });
    }
    let verification;
    try {
      verification = await deps.turnstile.verify({ secret, token, remoteIp: context.ip });
    } catch (error) {
      deps.logger.warn(
        { err: error, requestId: context.requestId },
        'turnstile verification unavailable',
      );
      throw new AppError('TURNSTILE_FAILED', { reason: 'unavailable' }, { cause: error });
    }
    if (!verification.success) {
      deps.logger.info(
        { errorCodes: verification.errorCodes, requestId: context.requestId },
        'turnstile rejected a token',
      );
      throw new AppError('TURNSTILE_FAILED', { reason: 'rejected' });
    }
    if (deps.expectedHostname !== null && verification.hostname !== deps.expectedHostname) {
      deps.logger.warn(
        { hostname: verification.hostname, requestId: context.requestId },
        'turnstile token was issued for another hostname',
      );
      throw new AppError('TURNSTILE_FAILED', { reason: 'hostname' });
    }
  }

  return {
    async submit(input, context) {
      const settings = await deps.settings.getPublic();
      if (!resolveFeatureFlags(settings.features).contactForm) {
        throw new AppError('NOT_FOUND', { reason: 'contact-form-disabled' });
      }
      if (input.website !== undefined && input.website !== '') {
        // Honeypot filled: answer exactly like a success so bots learn nothing.
        deps.logger.info({ requestId: context.requestId }, 'contact honeypot triggered');
        return;
      }
      if (settings.turnstileSiteKey !== null) {
        await verifyTurnstile(input.turnstileToken, context);
      }
      await deps.repository.insert({
        category: input.category,
        privacyRequestType: input.privacyRequestType ?? null,
        name: input.name,
        email: input.email,
        message: input.message,
        locale: input.locale,
        country: context.country,
      });
    },
  };
}
