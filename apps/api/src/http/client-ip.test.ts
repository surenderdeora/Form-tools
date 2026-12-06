import { describe, expect, it } from 'vitest';
import {
  createClientKeyer,
  createTrustMatcher,
  networkOf,
  normalizeIp,
  resolveClientAddress,
} from './client-ip';

describe('trust matcher', () => {
  it('understands presets, CIDR ranges and single addresses', () => {
    const trusted = createTrustMatcher([
      'loopback',
      'uniquelocal',
      '203.0.113.0/24',
      '2001:db8::1',
    ]);
    for (const address of [
      '127.0.0.1',
      '::1',
      '10.1.2.3',
      '172.20.0.5',
      '192.168.1.1',
      'fd00::5',
    ]) {
      expect(trusted(address), address).toBe(true);
    }
    expect(trusted('203.0.113.250')).toBe(true);
    expect(trusted('2001:db8::1')).toBe(true);
    expect(trusted('::ffff:10.0.0.7')).toBe(true);
    for (const address of ['8.8.8.8', '172.32.0.1', '2001:db8::2', 'not-an-ip', '']) {
      expect(trusted(address), address).toBe(false);
    }
    const linkLocal = createTrustMatcher(['linklocal']);
    expect(linkLocal('169.254.1.1')).toBe(true);
    expect(linkLocal('fe80::1')).toBe(true);
    expect(linkLocal('127.0.0.1')).toBe(false);
  });

  it('normalizes IPv4-mapped IPv6 addresses', () => {
    expect(normalizeIp('::ffff:198.51.100.4')).toBe('198.51.100.4');
    expect(normalizeIp(' 2001:DB8::A ')).toBe('2001:db8::a');
    expect(normalizeIp('example.com')).toBeNull();
  });
});

describe('resolveClientAddress', () => {
  const trusted = createTrustMatcher(['10.0.0.0/8']);
  const headers = { 'cf-connecting-ip': '198.51.100.23', 'cf-ipcountry': 'in' };

  it('uses Cloudflare headers only when the peer is a trusted proxy', () => {
    expect(resolveClientAddress('::ffff:10.0.0.2', headers, trusted)).toEqual({
      ip: '198.51.100.23',
      country: 'IN',
    });
    expect(resolveClientAddress('203.0.113.9', headers, trusted)).toEqual({
      ip: '203.0.113.9',
      country: null,
    });
    expect(resolveClientAddress(undefined, headers, trusted)).toEqual({ ip: null, country: null });
  });

  it('falls back to the peer for missing or malformed headers and drops unknown countries', () => {
    expect(resolveClientAddress('10.0.0.2', {}, trusted)).toEqual({
      ip: '10.0.0.2',
      country: null,
    });
    expect(
      resolveClientAddress(
        '10.0.0.2',
        { 'cf-connecting-ip': 'garbage', 'cf-ipcountry': 'XX' },
        trusted,
      ),
    ).toEqual({ ip: '10.0.0.2', country: null });
    expect(
      resolveClientAddress(
        '10.0.0.2',
        { 'cf-connecting-ip': ['1.1.1.1', '2.2.2.2'], 'cf-ipcountry': 'T1' },
        trusted,
      ),
    ).toEqual({ ip: '10.0.0.2', country: null });
  });
});

describe('rate-limit identities', () => {
  it('are stable, pseudonymous and separate per part', () => {
    const keyer = createClientKeyer(new Uint8Array(32).fill(7));
    const first = keyer('198.51.100.1');
    expect(first).toBe(keyer('198.51.100.1'));
    expect(first).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(first).not.toContain('198');
    expect(keyer('198.51.100.1', 'ua')).not.toBe(first);
    expect(keyer('ab', 'c')).not.toBe(keyer('a', 'bc'));
    expect(createClientKeyer(new Uint8Array(32).fill(8))('198.51.100.1')).not.toBe(first);
  });

  it('group an IPv6 household by its /56 prefix', () => {
    expect(networkOf('2001:db8:aa:bb01::1')).toBe(networkOf('2001:db8:aa:bbff::2'));
    expect(networkOf('2001:db8:aa:bc00::1')).not.toBe(networkOf('2001:db8:aa:bb00::1'));
    expect(networkOf('198.51.100.7')).toBe('198.51.100.7');
  });
});
