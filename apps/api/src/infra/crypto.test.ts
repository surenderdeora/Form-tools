import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { encryptionKeysSchema } from '@formtools/config/env';
import { createSecretBox } from './crypto';

const key = (byte: number) => Buffer.alloc(32, byte).toString('base64');
const oldRing = encryptionKeysSchema.parse(`k1:${key(1)}`);
const rotatedRing = encryptionKeysSchema.parse(`k2:${key(2)},k1:${key(1)}`);

describe('secret box (AES-256-GCM)', () => {
  it('round-trips any text, with a fresh IV every time', () => {
    const box = createSecretBox(rotatedRing);
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 200 }), (plaintext) => {
        expect(box.decrypt(box.encrypt(plaintext, 'ctx'), 'ctx')).toBe(plaintext);
      }),
    );
    expect(box.encrypt('same', 'ctx')).not.toBe(box.encrypt('same', 'ctx'));
  });

  it('binds the ciphertext to its context and detects tampering', () => {
    const box = createSecretBox(rotatedRing);
    const payload = box.encrypt('refresh-token', 'google.refresh-token');
    expect(() => box.decrypt(payload, 'smtp.password')).toThrow(
      expect.objectContaining({ code: 'INTERNAL' }),
    );
    const parts = payload.split('.');
    const ciphertext = Buffer.from(parts[3] ?? '', 'base64url');
    ciphertext[0] = (ciphertext[0] ?? 0) ^ 1;
    parts[3] = ciphertext.toString('base64url');
    expect(() => box.decrypt(parts.join('.'), 'google.refresh-token')).toThrow();
  });

  it('decrypts with retired keys and flags payloads that need re-encryption', () => {
    const legacy = createSecretBox(oldRing).encrypt('secret', 'name');
    const current = createSecretBox(rotatedRing);
    expect(current.decrypt(legacy, 'name')).toBe('secret');
    expect(current.keyIdOf(legacy)).toBe('k1');
    expect(current.needsRotation(legacy)).toBe(true);
    expect(current.needsRotation(current.encrypt('secret', 'name'))).toBe(false);
    expect(current.activeKeyId).toBe('k2');
  });

  it('refuses payloads it cannot interpret', () => {
    const box = createSecretBox(oldRing);
    const fromRotated = createSecretBox(rotatedRing).encrypt('x', 'n');
    expect(() => box.decrypt(fromRotated, 'n')).toThrow(); // k2 unknown to the old ring
    for (const bad of ['', 'plain text', 'v0.k1.a.b.c', 'v1.k1.short.ct.tag']) {
      expect(() => box.decrypt(bad, 'n')).toThrow();
    }
    expect(box.keyIdOf('garbage')).toBeNull();
    expect(box.needsRotation('garbage')).toBe(true);
  });
});
