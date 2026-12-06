import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { adminPathSchema, ENV_SCHEMAS, parseEnv } from '@formtools/config/env';
import { buildDevEnv, devDataDirs, validateDevEnv } from './dev-env';
import { EnvFileError, parseEnvFile, serializeEnv } from './env-file';
import {
  encryptionKeyEntry,
  randomBase64Url,
  randomHex,
  randomLowerAlnum,
  type RandomSource,
} from './secrets';

/** Deterministic source cycling through the given bytes. */
function fixedRandom(bytes: readonly number[]): RandomSource {
  let index = 0;
  return (size) => {
    const out = Buffer.alloc(size);
    for (let i = 0; i < size; i += 1) {
      out[i] = bytes[index % bytes.length] ?? 0;
      index += 1;
    }
    return out;
  };
}

describe('secret generators', () => {
  it('produce the requested shapes', () => {
    expect(randomHex(32)).toMatch(/^[0-9a-f]{64}$/);
    expect(randomBase64Url(32)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(encryptionKeyEntry('k1')).toMatch(/^k1:[A-Za-z0-9+/]{43}=$/);
    expect(randomLowerAlnum(24)).toMatch(/^[a-z0-9]{24}$/);
    expect(randomHex(32)).not.toBe(randomHex(32));
  });

  it('discards biased bytes instead of folding them with modulo', () => {
    // 252..255 would map to "a".."d" with a naive modulo; they must be skipped.
    expect(randomLowerAlnum(3, fixedRandom([255, 252, 0, 1, 35]))).toBe('ab9');
  });

  it('always yields a valid ADMIN_PATH', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 64 }), (seed) => {
        const value = randomLowerAlnum(24, fixedRandom([...seed, 7]));
        expect(adminPathSchema.safeParse(value).success).toBe(true);
      }),
    );
  });
});

describe('env files', () => {
  it('round-trips plain and quoted values with comments', () => {
    const text = serializeEnv(
      [
        { key: 'A', value: 'plain', comment: ['First'] },
        { key: 'B_PATH', value: 'D:/Form tools/.data/media' },
        { key: 'C', value: 'k1:abc+/=' },
      ],
      ['Header'],
    );
    expect(text).toBe(
      '# Header\n\n# First\nA=plain\nB_PATH="D:/Form tools/.data/media"\nC=k1:abc+/=\n',
    );
    expect(Object.fromEntries(parseEnvFile(text))).toEqual({
      A: 'plain',
      B_PATH: 'D:/Form tools/.data/media',
      C: 'k1:abc+/=',
    });
    expect(parseEnvFile("X='single quoted'\r\n").get('X')).toBe('single quoted');
  });

  it('refuses names and values that would be misread', () => {
    expect(() => serializeEnv([{ key: 'lower', value: 'x' }])).toThrow(EnvFileError);
    expect(() =>
      serializeEnv([
        { key: 'A', value: '1' },
        { key: 'A', value: '2' },
      ]),
    ).toThrow(/duplicate/);
    for (const value of ['$HOME', 'a\\b', 'say "hi"', 'line\nbreak', '`cmd`']) {
      expect(() => serializeEnv([{ key: 'V', value }])).toThrow(/cannot be written safely/);
    }
    expect(() => parseEnvFile('not a pair')).toThrow(/line 1/);
    expect(() => parseEnvFile('A=1\nA=2')).toThrow(/duplicate A/);
  });
});

describe('dev environment', () => {
  const entries = buildDevEnv({ repoRoot: 'D:\\Form tools' });
  const values = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));

  it('is accepted by every app schema', () => {
    expect(() => {
      validateDevEnv(entries);
    }).not.toThrow();
    for (const schema of Object.values(ENV_SCHEMAS)) {
      expect(() => parseEnv(schema, 'test', values)).not.toThrow();
    }
  });

  it('wires the generated passwords into the connection URLs', () => {
    expect(values.DATABASE_URL).toContain(`formtools_app:${values.POSTGRES_APP_PASSWORD ?? '?'}@`);
    expect(values.MIGRATION_DATABASE_URL).toContain(
      `formtools_migrator:${values.POSTGRES_MIGRATOR_PASSWORD ?? '?'}@`,
    );
    expect(values.VALKEY_URL).toContain(`:${values.VALKEY_PASSWORD ?? '?'}@`);
    expect(new Set([values.POSTGRES_PASSWORD, values.POSTGRES_APP_PASSWORD]).size).toBe(2);
  });

  it('uses forward-slash absolute data folders under the repository', () => {
    expect(devDataDirs(entries)).toEqual([
      'D:/Form tools/.data/media',
      'D:/Form tools/.data/backup-triggers',
    ]);
    expect(() => serializeEnv(entries)).not.toThrow();
  });

  it('reports invalid values through the schemas', () => {
    const broken = entries.map((entry) =>
      entry.key === 'ADMIN_PATH' ? { ...entry, value: 'admin' } : entry,
    );
    expect(() => {
      validateDevEnv(broken);
    }).toThrow(/ADMIN_PATH/);
  });
});
