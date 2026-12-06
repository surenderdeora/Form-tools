/**
 * Authenticated encryption for stored secrets (AGENTS.md §13: OAuth refresh tokens and other
 * credentials encrypted at rest with AES-256-GCM, key from env, rotation supported).
 *
 * Payload format: `v1.<keyId>.<iv>.<ciphertext>.<tag>` (base64url parts). The context string
 * (e.g. the secret's name) is bound as additional authenticated data, so a ciphertext copied to
 * another row fails to decrypt.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { EncryptionKeyring } from '@formtools/config/env';
import { AppError } from '@formtools/shared/errors';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface SecretBox {
  /** Encrypts with the active key. */
  encrypt(plaintext: string, context: string): string;
  /** Decrypts with whichever key the payload names; throws INTERNAL if it was tampered with. */
  decrypt(payload: string, context: string): string;
  /** Key id recorded in a payload, or null when the payload is not in this format. */
  keyIdOf(payload: string): string | null;
  /** True when the payload was encrypted with a key other than the active one. */
  needsRotation(payload: string): boolean;
  readonly activeKeyId: string;
}

function aad(context: string): Buffer {
  return Buffer.from(`formtools:${VERSION}:${context}`, 'utf8');
}

function decryptFailed(reason: string): AppError {
  return new AppError('INTERNAL', { reason: `secret-${reason}` });
}

export function createSecretBox(keyring: EncryptionKeyring): SecretBox {
  function parse(payload: string) {
    const parts = payload.split('.');
    if (parts.length !== 5 || parts[0] !== VERSION) return null;
    const [, keyId = '', iv = '', ciphertext = '', tag = ''] = parts;
    return { keyId, iv, ciphertext, tag };
  }

  return {
    activeKeyId: keyring.active.id,

    encrypt(plaintext, context) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, keyring.active.key, iv, {
        authTagLength: TAG_BYTES,
      });
      cipher.setAAD(aad(context));
      const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return [
        VERSION,
        keyring.active.id,
        iv.toString('base64url'),
        ciphertext.toString('base64url'),
        tag.toString('base64url'),
      ].join('.');
    },

    decrypt(payload, context) {
      const parts = parse(payload);
      if (parts === null) throw decryptFailed('format');
      const key = keyring.keys.get(parts.keyId);
      if (key === undefined) throw decryptFailed('unknown-key');
      const iv = Buffer.from(parts.iv, 'base64url');
      const tag = Buffer.from(parts.tag, 'base64url');
      if (iv.byteLength !== IV_BYTES || tag.byteLength !== TAG_BYTES) {
        throw decryptFailed('format');
      }
      try {
        const decipher = createDecipheriv(ALGORITHM, key.key, iv, { authTagLength: TAG_BYTES });
        decipher.setAAD(aad(context));
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(Buffer.from(parts.ciphertext, 'base64url')),
          decipher.final(),
        ]).toString('utf8');
      } catch (error) {
        throw new AppError('INTERNAL', { reason: 'secret-authentication' }, { cause: error });
      }
    },

    keyIdOf(payload) {
      return parse(payload)?.keyId ?? null;
    },

    needsRotation(payload) {
      return parse(payload)?.keyId !== keyring.active.id;
    },
  };
}
