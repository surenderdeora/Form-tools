/**
 * Reads integration credentials. Plaintext secrets exist only in memory for the duration of the
 * call that needs them; they are never cached, logged or returned by any endpoint.
 */
import type { IntegrationSecretName } from '@formtools/shared/schemas/settings';
import type { Logger } from '@formtools/shared/server/logger';
import type { SecretBox } from '../../infra/crypto';
import type { IntegrationSecretsRepository } from './repository';

export interface IntegrationSecretsService {
  /** The decrypted secret, or null when it is not configured or cannot be decrypted. */
  get(name: IntegrationSecretName): Promise<string | null>;
}

export function createIntegrationSecretsService(deps: {
  readonly repository: IntegrationSecretsRepository;
  readonly secretBox: SecretBox;
  readonly logger: Logger;
}): IntegrationSecretsService {
  return {
    async get(name) {
      const stored = await deps.repository.find(name);
      if (stored === null) return null;
      try {
        return deps.secretBox.decrypt(stored.ciphertext, name);
      } catch (error) {
        // A missing or rotated-away key: the integration behaves as unconfigured until fixed.
        // `secretName`, not `secret`: the logger redacts every field called `secret`.
        deps.logger.error({ err: error, secretName: name }, 'stored secret cannot be decrypted');
        return null;
      }
    },
  };
}
