/** Cryptographically secure generators for every secret the setup script writes. */
import { randomBytes } from 'node:crypto';

export type RandomSource = (size: number) => Buffer;

export const systemRandom: RandomSource = (size) => randomBytes(size);

const LOWER_ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Largest multiple of 36 below 256: bytes at or above it are discarded to avoid modulo bias. */
const UNBIASED_LIMIT = 256 - (256 % LOWER_ALNUM.length);

/** Uniformly random string of lowercase letters and digits (used for ADMIN_PATH). */
export function randomLowerAlnum(length: number, random: RandomSource = systemRandom): string {
  let result = '';
  while (result.length < length) {
    for (const byte of random(length * 2)) {
      if (byte >= UNBIASED_LIMIT) continue;
      result += LOWER_ALNUM.charAt(byte % LOWER_ALNUM.length);
      if (result.length === length) break;
    }
  }
  return result;
}

/** Hex secret: safe inside connection URLs without escaping (database and Valkey passwords). */
export function randomHex(bytes: number, random: RandomSource = systemRandom): string {
  return random(bytes).toString('hex');
}

/** URL-safe secret (tokens that may appear in URLs or headers). */
export function randomBase64Url(bytes: number, random: RandomSource = systemRandom): string {
  return random(bytes).toString('base64url');
}

/** One `ENCRYPTION_KEYS` entry: `<id>:<base64 of 32 random bytes>` (AES-256-GCM key). */
export function encryptionKeyEntry(id: string, random: RandomSource = systemRandom): string {
  return `${id}:${random(32).toString('base64')}`;
}
