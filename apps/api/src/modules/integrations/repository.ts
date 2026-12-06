/** Encrypted integration credentials (`integration_secrets`). */
import { eq } from 'drizzle-orm';
import type { Database } from '@formtools/db';
import { integrationSecrets } from '@formtools/db/schema';
import type { IntegrationSecretName } from '@formtools/shared/schemas/settings';

export interface StoredSecret {
  readonly keyId: string;
  readonly ciphertext: string;
}

export interface IntegrationSecretsRepository {
  find(name: IntegrationSecretName): Promise<StoredSecret | null>;
}

export function createIntegrationSecretsRepository(db: Database): IntegrationSecretsRepository {
  return {
    async find(name) {
      const [row] = await db
        .select({ keyId: integrationSecrets.keyId, ciphertext: integrationSecrets.ciphertext })
        .from(integrationSecrets)
        .where(eq(integrationSecrets.name, name))
        .limit(1);
      return row ?? null;
    },
  };
}
