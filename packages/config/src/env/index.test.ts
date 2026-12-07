import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  allEnvKeys,
  apiEnvSchema,
  devServicesEnvSchema,
  EnvValidationError,
  encryptionKeysSchema,
  isLoopbackIpLiteral,
  migrateEnvSchema,
  originSchema,
  parseEnv,
  trustProxySchema,
  webEnvSchema,
  workerEnvSchema,
} from './index';

const KEY_A = Buffer.alloc(32, 1).toString('base64');
const KEY_B = Buffer.alloc(32, 2).toString('base64');
const SECRET = 'x'.repeat(40);

const validWeb = {
  NODE_ENV: 'production',
  SITE_URL: 'https://example.com',
  API_INTERNAL_URL: 'http://api:4000/',
  ADMIN_PATH: 'k3x9-admin-area-7q2m',
  REVALIDATE_SECRET: SECRET,
};

const validApi = {
  SITE_URL: 'https://example.com',
  DATABASE_URL: 'postgres://app:pw@db:5432/formtools',
  VALKEY_URL: 'redis://:pw@valkey:6379/0',
  WEB_INTERNAL_URL: 'http://web:3000',
  REVALIDATE_SECRET: SECRET,
  ENCRYPTION_KEYS: `k1:${KEY_A}`,
  MEDIA_DIR: '/data/media',
};

describe('parseEnv', () => {
  it('parses a valid web environment and normalises URLs', () => {
    const env = parseEnv(webEnvSchema, 'web', validWeb);
    expect(env.SITE_URL).toBe('https://example.com');
    expect(env.API_INTERNAL_URL).toBe('http://api:4000');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.APP_VERSION).toBe('dev');
  });

  it('lists every missing variable by name in one error', () => {
    try {
      parseEnv(webEnvSchema, 'web', {});
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const message = (error as EnvValidationError).message;
      expect(message).toContain('Invalid environment for web');
      expect(message).toContain('SITE_URL: is required but not set');
      expect(message).toContain('ADMIN_PATH: is required but not set');
      expect(message).toContain('REVALIDATE_SECRET: is required but not set');
      expect(message).toContain('.env.example');
    }
  });

  it('treats empty strings as unset so defaults apply', () => {
    const env = parseEnv(webEnvSchema, 'web', { ...validWeb, LOG_LEVEL: '', APP_VERSION: '  ' });
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.APP_VERSION).toBe('dev');
  });

  it('never echoes secret values in the error message', () => {
    const leaked = 'short-secret-value';
    try {
      parseEnv(webEnvSchema, 'web', { ...validWeb, REVALIDATE_SECRET: leaked });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain(leaked);
      expect((error as Error).message).toContain('REVALIDATE_SECRET');
    }
  });

  it('rejects an admin path that is too short or has invalid characters', () => {
    expect(() => parseEnv(webEnvSchema, 'web', { ...validWeb, ADMIN_PATH: 'admin' })).toThrow(
      /ADMIN_PATH/,
    );
    expect(() =>
      parseEnv(webEnvSchema, 'web', { ...validWeb, ADMIN_PATH: 'Admin_Path_With_Caps' }),
    ).toThrow(/ADMIN_PATH/);
  });

  it('accepts any web server hostname except a loopback IP literal', () => {
    for (const hostname of ['0.0.0.0', 'localhost', '::', 'a1b2c3d4e5f6', '10.0.0.5']) {
      expect(parseEnv(webEnvSchema, 'web', { ...validWeb, HOSTNAME: hostname }).HOSTNAME).toBe(
        hostname,
      );
    }
    expect(parseEnv(webEnvSchema, 'web', validWeb).HOSTNAME).toBeUndefined();
    for (const hostname of ['127.0.0.1', '127.8.9.10', '::1', '[::1]']) {
      expect(() => parseEnv(webEnvSchema, 'web', { ...validWeb, HOSTNAME: hostname })).toThrow(
        /HOSTNAME: must not be a loopback IP/,
      );
    }
  });

  it('recognises loopback IP literals only', () => {
    expect(isLoopbackIpLiteral('127.0.0.1')).toBe(true);
    expect(isLoopbackIpLiteral('[::1]')).toBe(true);
    expect(isLoopbackIpLiteral('128.0.0.1')).toBe(false);
    expect(isLoopbackIpLiteral('localhost')).toBe(false);
    expect(isLoopbackIpLiteral('[::2]')).toBe(false);
  });

  it('parses the api environment with defaults', () => {
    const env = parseEnv(apiEnvSchema, 'api', validApi);
    expect(env.API_PORT).toBe(4000);
    expect(env.API_HOST).toBe('0.0.0.0');
    expect(env.TRUST_PROXY).toEqual(['loopback']);
    expect(env.SETUP_TOKEN).toBeUndefined();
    expect(env.ENCRYPTION_KEYS.active.id).toBe('k1');
  });

  it('rejects non-postgres database URLs and non-redis valkey URLs', () => {
    expect(() =>
      parseEnv(apiEnvSchema, 'api', { ...validApi, DATABASE_URL: 'mysql://db/x' }),
    ).toThrow(/DATABASE_URL/);
    expect(() =>
      parseEnv(apiEnvSchema, 'api', { ...validApi, VALKEY_URL: 'http://valkey' }),
    ).toThrow(/VALKEY_URL/);
  });

  it('parses worker and migrate environments', () => {
    const worker = parseEnv(workerEnvSchema, 'worker', {
      ...validApi,
      BACKUP_TRIGGER_DIR: '/data/backup-requests',
    });
    expect(worker.BACKUP_TRIGGER_DIR).toBe('/data/backup-requests');
    const migrate = parseEnv(migrateEnvSchema, 'migrate', {
      MIGRATION_DATABASE_URL: 'postgres://migrator:pw@db:5432/formtools',
      APP_DB_USER: 'formtools_app',
    });
    expect(migrate.APP_DB_USER).toBe('formtools_app');
    expect(() =>
      parseEnv(migrateEnvSchema, 'migrate', {
        MIGRATION_DATABASE_URL: 'postgres://migrator:pw@db:5432/formtools',
        APP_DB_USER: 'app; DROP TABLE x',
      }),
    ).toThrow(/APP_DB_USER/);
  });
});

describe('originSchema', () => {
  it('accepts origins and strips the trailing slash', () => {
    expect(originSchema.parse('https://example.com/')).toBe('https://example.com');
    expect(originSchema.parse('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('rejects paths, queries, fragments and other protocols', () => {
    expect(originSchema.safeParse('https://example.com/app').success).toBe(false);
    expect(originSchema.safeParse('https://example.com/?a=1').success).toBe(false);
    expect(originSchema.safeParse('https://example.com/#x').success).toBe(false);
    expect(originSchema.safeParse('ftp://example.com').success).toBe(false);
    expect(originSchema.safeParse('example.com').success).toBe(false);
  });
});

describe('encryptionKeysSchema', () => {
  it('uses the first key as active and keeps the rest for decryption', () => {
    const ring = encryptionKeysSchema.parse(`k2:${KEY_B}, k1:${KEY_A}`);
    expect(ring.active.id).toBe('k2');
    expect([...ring.keys.keys()]).toEqual(['k2', 'k1']);
    expect(ring.keys.get('k1')?.key).toEqual(new Uint8Array(32).fill(1));
  });

  it('rejects wrong key sizes, bad ids, duplicates and empty input', () => {
    const shortKey = Buffer.alloc(16).toString('base64');
    expect(encryptionKeysSchema.safeParse(`k1:${shortKey}`).success).toBe(false);
    expect(encryptionKeysSchema.safeParse(`K1:${KEY_A}`).success).toBe(false);
    expect(encryptionKeysSchema.safeParse(`k1:${KEY_A},k1:${KEY_B}`).success).toBe(false);
    expect(encryptionKeysSchema.safeParse(KEY_A).success).toBe(false);
    expect(encryptionKeysSchema.safeParse('').success).toBe(false);
  });
});

describe('trustProxySchema', () => {
  it('accepts CIDRs, addresses and presets', () => {
    expect(trustProxySchema.parse('172.30.0.0/24, loopback, ::1')).toEqual([
      '172.30.0.0/24',
      'loopback',
      '::1',
    ]);
  });

  it('rejects hostnames, hex words, bad prefixes and junk', () => {
    expect(trustProxySchema.safeParse('caddy').success).toBe(false);
    expect(trustProxySchema.safeParse('cafe').success).toBe(false);
    expect(trustProxySchema.safeParse('10.0.0.0/33').success).toBe(false);
    expect(trustProxySchema.safeParse('10.0.0.0/8/1').success).toBe(false);
    expect(trustProxySchema.safeParse('10.0.0.0/8; rm -rf').success).toBe(false);
    expect(trustProxySchema.safeParse(' , ').success).toBe(false);
  });
});

describe('.env.example', () => {
  const example = readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8');
  const keys = example
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.slice(0, line.indexOf('=')));

  it('documents exactly the variables defined by the schemas, once each', () => {
    expect([...keys].sort()).toEqual(allEnvKeys());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('contains no secret values', () => {
    for (const key of Object.keys(devServicesEnvSchema.shape)) {
      expect(example).toContain(`\n${key}=\n`);
    }
    for (const key of ['ADMIN_PATH', 'REVALIDATE_SECRET', 'ENCRYPTION_KEYS', 'SETUP_TOKEN']) {
      expect(example).toContain(`\n${key}=\n`);
    }
  });
});
