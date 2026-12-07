import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { encryptionKeysSchema } from '@formtools/config/env';
import { TURNSTILE } from '@formtools/shared/constants';
import { createHttpClient } from '@formtools/shared/http';
import { INTEGRATION_SECRET_NAMES } from '@formtools/shared/schemas/settings';
import { createSecretBox } from '../../infra/crypto';
import { createIntegrationSecretsService } from '../integrations/service';
import { createTurnstileClient } from './turnstile';

function fakeFetch(responses: Response[]) {
  const requests: { url: string; form: URLSearchParams }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    requests.push({
      url: input instanceof Request ? input.url : String(input),
      form: new URLSearchParams(init?.body instanceof URLSearchParams ? init.body : ''),
    });
    const next = responses.shift();
    if (next === undefined) throw new Error('unexpected request');
    return Promise.resolve(next);
  };
  return { fetchImpl, requests };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Turnstile client', () => {
  it('posts the documented form fields and reads the verdict', async () => {
    const { fetchImpl, requests } = fakeFetch([
      json({ success: true, 'error-codes': [], hostname: 'forms.example' }),
    ]);
    const client = createTurnstileClient(
      createHttpClient({ name: 'turnstile', fetchImpl, sleep: () => Promise.resolve() }),
    );
    const result = await client.verify({
      secret: 's3cret',
      token: 'tok',
      remoteIp: '198.51.100.1',
    });
    expect(result).toEqual({ success: true, errorCodes: [], hostname: 'forms.example' });
    expect(requests[0]?.url).toBe(TURNSTILE.siteverifyUrl);
    expect(Object.fromEntries(requests[0]?.form ?? [])).toMatchObject({
      secret: 's3cret',
      response: 'tok',
      remoteip: '198.51.100.1',
    });
    expect(requests[0]?.form.get('idempotency_key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('retries server errors with the same idempotency key and omits an unknown IP', async () => {
    const { fetchImpl, requests } = fakeFetch([
      json({ success: false, 'error-codes': ['internal-error'] }, 500),
      json({ success: false, 'error-codes': ['invalid-input-response'] }),
    ]);
    const client = createTurnstileClient(
      createHttpClient({ name: 'turnstile', fetchImpl, sleep: () => Promise.resolve() }),
    );
    const result = await client.verify({ secret: 's', token: 't', remoteIp: null });
    expect(result).toEqual({
      success: false,
      errorCodes: ['invalid-input-response'],
      hostname: null,
    });
    expect(requests).toHaveLength(2);
    expect(requests[0]?.form.get('idempotency_key')).toBe(requests[1]?.form.get('idempotency_key'));
    expect(requests[0]?.form.has('remoteip')).toBe(false);
  });
});

describe('integration secrets', () => {
  it('treat an undecryptable secret as not configured and log it', async () => {
    const lines: string[] = [];
    const logger = pino({ level: 'info' }, { write: (line: string) => lines.push(line) });
    const name = INTEGRATION_SECRET_NAMES.turnstileSecretKey;
    const plaintext = 'plaintext-turnstile-secret-value';
    const foreign = createSecretBox(
      encryptionKeysSchema.parse(`zz:${Buffer.alloc(32, 9).toString('base64')}`),
    ).encrypt(plaintext, name);
    const service = createIntegrationSecretsService({
      repository: { find: () => Promise.resolve({ keyId: 'zz', ciphertext: foreign }) },
      secretBox: createSecretBox(
        encryptionKeysSchema.parse(`k1:${Buffer.alloc(32, 1).toString('base64')}`),
      ),
      logger,
    });
    expect(await service.get(name)).toBeNull();
    const logged = lines.join('');
    expect(logged).toContain('stored secret cannot be decrypted');
    expect(logged).toContain(`"secretName":"${name}"`);
    expect(logged).not.toContain(plaintext);
    expect(logged).not.toContain(foreign);
  });
});
