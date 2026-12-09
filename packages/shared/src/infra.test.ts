import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  addDays,
  comparisonRange,
  dayKeyOf,
  dayRangeToUtc,
  daysBetweenInclusive,
  formatDayKey,
  formatDisplayDay,
  isValidTimeZone,
  localDayKey,
  parseDayKey,
  resolveDatePreset,
  startOfDayUtc,
  timeZoneOffsetMinutes,
} from './dates';
import { AppError } from './errors';
import { createHttpClient, parseRetryAfter } from './http';
import { createLogger, REDACT_PATHS } from './server/logger';

describe('dates and time zones', () => {
  it('validates time zones and day keys', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(parseDayKey('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseDayKey('2025-02-29')).toBeNull();
    expect(parseDayKey('2025-13-01')).toBeNull();
    expect(parseDayKey('25-1-1')).toBeNull();
    expect(formatDayKey({ year: 5, month: 1, day: 2 })).toBe('0005-01-02');
  });

  it('formats days for readers without shifting them', () => {
    expect(formatDisplayDay('2026-12-07', 'en')).toBe('7 December 2026');
    expect(formatDisplayDay('2026-01-01', 'en')).toBe('1 January 2026');
    expect(formatDisplayDay('2026-12-07', 'hi')).toBe('7 दिसंबर 2026');
    expect(formatDisplayDay('2026-02-30', 'en')).toBeNull();
  });

  it('computes offsets, including DST zones', () => {
    expect(timeZoneOffsetMinutes(new Date('2026-06-01T00:00:00Z'), 'Asia/Kolkata')).toBe(330);
    expect(timeZoneOffsetMinutes(new Date('2026-01-15T12:00:00Z'), 'America/New_York')).toBe(-300);
    expect(timeZoneOffsetMinutes(new Date('2026-07-15T12:00:00Z'), 'America/New_York')).toBe(-240);
  });

  it('finds the local day and its UTC start', () => {
    const lateEvening = new Date('2026-12-05T19:00:00Z');
    expect(dayKeyOf(lateEvening, 'Asia/Kolkata')).toBe('2026-12-06');
    expect(dayKeyOf(lateEvening, 'UTC')).toBe('2026-12-05');
    expect(dayKeyOf(lateEvening)).toBe('2026-12-06');
    // Built from the device's own clock, so the day is the same in every time zone.
    expect(localDayKey(new Date(2026, 2, 7, 23, 59, 59))).toBe('2026-03-07');
    expect(localDayKey(new Date(2026, 2, 8, 0, 0, 0))).toBe('2026-03-08');
    expect(localDayKey(new Date(2028, 1, 29, 12))).toBe('2028-02-29');
    expect(startOfDayUtc('2026-12-06', 'Asia/Kolkata').toISOString()).toBe(
      '2026-12-05T18:30:00.000Z',
    );
    expect(startOfDayUtc('2026-03-08', 'America/New_York').toISOString()).toBe(
      '2026-03-08T05:00:00.000Z',
    );
    expect(startOfDayUtc('2026-03-09', 'America/New_York').toISOString()).toBe(
      '2026-03-09T04:00:00.000Z',
    );
    expect(() => startOfDayUtc('bad', 'UTC')).toThrow(RangeError);
  });

  it('does day arithmetic across months and leap years', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetweenInclusive('2026-12-01', '2026-12-07')).toBe(7);
    expect(() => addDays('x', 1)).toThrow(RangeError);
    expect(() => daysBetweenInclusive('x', '2026-01-01')).toThrow(RangeError);
  });

  it('resolves report presets and comparison periods', () => {
    const now = new Date('2026-12-06T06:00:00Z');
    expect(resolveDatePreset('today', now, 'Asia/Kolkata')).toEqual({
      from: '2026-12-06',
      to: '2026-12-06',
    });
    expect(resolveDatePreset('yesterday', now)).toEqual({ from: '2026-12-05', to: '2026-12-05' });
    expect(resolveDatePreset('7d', now)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(resolveDatePreset('30d', now).from).toBe('2026-11-07');
    expect(resolveDatePreset('90d', now).from).toBe('2026-09-08');
    expect(resolveDatePreset('12m', now).from).toBe('2025-12-07');
    const week = { from: '2026-11-30', to: '2026-12-06' };
    expect(comparisonRange(week, 'none')).toBeNull();
    expect(comparisonRange(week, 'previous-period')).toEqual({
      from: '2026-11-23',
      to: '2026-11-29',
    });
    expect(comparisonRange({ from: '2024-02-29', to: '2024-02-29' }, 'previous-year')).toEqual({
      from: '2023-02-28',
      to: '2023-02-28',
    });
    const utc = dayRangeToUtc({ from: '2026-12-06', to: '2026-12-06' }, 'Asia/Kolkata');
    expect(utc.start.toISOString()).toBe('2026-12-05T18:30:00.000Z');
    expect(utc.end.toISOString()).toBe('2026-12-06T18:30:00.000Z');
  });
});

describe('http client', () => {
  const noSleep = (): Promise<void> => Promise.resolve();

  function respond(
    status: number,
    body: unknown = {},
    headers: Record<string, string> = {},
  ): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    });
  }

  it('retries retryable statuses with backoff and returns the final response', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(respond(503))
      .mockResolvedValueOnce(respond(200, { ok: true }));
    const sleep = vi.fn(noSleep);
    const client = createHttpClient({
      name: 't',
      fetchImpl,
      sleep,
      random: () => 0.5,
      baseUrl: 'https://api.test/',
    });
    const result = await client.json({ url: '/v1/x' }, z.object({ ok: z.boolean() }));
    expect(result).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://api.test/v1/x');
    expect(sleep).toHaveBeenCalledWith(125);
  });

  it('honours Retry-After and caps the delay', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(respond(429, {}, { 'retry-after': '120' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sleep = vi.fn(noSleep);
    const client = createHttpClient({ name: 't', fetchImpl, sleep, retryMaxDelayMs: 4000 });
    const response = await client.request({ url: 'https://x.test/a' });
    expect(response.status).toBe(204);
    expect(sleep).toHaveBeenCalledWith(4000);
    expect(parseRetryAfter('5', 0)).toBe(5000);
    expect(parseRetryAfter('Thu, 01 Jan 1970 00:00:10 GMT', 0)).toBe(10_000);
    expect(parseRetryAfter('soon', 0)).toBeNull();
    expect(parseRetryAfter(null, 0)).toBeNull();
  });

  it('does not retry non-idempotent requests unless marked idempotent', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(respond(502));
    const client = createHttpClient({
      name: 't',
      fetchImpl,
      sleep: noSleep,
      circuitBreaker: false,
    });
    const response = await client.request({
      url: 'https://x.test',
      method: 'POST',
      json: { a: 1 },
    });
    expect(response.status).toBe(502);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.body).toBe('{"a":1}');
    await client.request({ url: 'https://x.test', method: 'POST', idempotent: true, retries: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('maps timeouts and network failures to typed errors', async () => {
    const hang: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    const slow = createHttpClient({
      name: 't',
      fetchImpl: hang,
      sleep: noSleep,
      retries: 0,
      timeoutMs: 5,
    });
    await expect(slow.request({ url: 'https://x.test' })).rejects.toMatchObject({
      code: 'UPSTREAM_TIMEOUT',
    });

    const broken = createHttpClient({
      name: 't',
      fetchImpl: () => Promise.reject(new TypeError('fetch failed')),
      sleep: noSleep,
      retries: 1,
    });
    await expect(broken.request({ url: 'https://x.test' })).rejects.toMatchObject({
      code: 'UPSTREAM_FAILED',
    });

    const controller = new AbortController();
    controller.abort();
    const hangSpy = vi.fn(hang);
    const cancelled = createHttpClient({ name: 't', fetchImpl: hangSpy, sleep: noSleep });
    await expect(
      cancelled.request({ url: 'https://x.test', signal: controller.signal }),
    ).rejects.toMatchObject({
      code: 'PROCESSING_CANCELLED',
    });
    expect(hangSpy).not.toHaveBeenCalled();

    const inFlight = new AbortController();
    const pending = cancelled.request({ url: 'https://x.test', signal: inFlight.signal });
    inFlight.abort();
    await expect(pending).rejects.toMatchObject({ code: 'PROCESSING_CANCELLED' });
  });

  it('opens the circuit after repeated failures and recovers after the cooldown', async () => {
    let now = 0;
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(respond(500));
    const client = createHttpClient({
      name: 't',
      fetchImpl,
      sleep: noSleep,
      now: () => now,
      retries: 0,
      circuitBreaker: { failureThreshold: 2, cooldownMs: 1000 },
    });
    await client.request({ url: 'https://x.test' });
    await client.request({ url: 'https://x.test' });
    expect(client.circuitState()).toBe('open');
    await expect(client.request({ url: 'https://x.test' })).rejects.toBeInstanceOf(AppError);
    now = 1500;
    expect(client.circuitState()).toBe('half-open');
    await client.request({ url: 'https://x.test' });
    expect(client.circuitState()).toBe('open');
    now = 3000;
    fetchImpl.mockResolvedValueOnce(respond(200));
    await client.request({ url: 'https://x.test' });
    expect(client.circuitState()).toBe('closed');
  });

  it('rejects non-2xx, invalid JSON and unexpected shapes in json()', async () => {
    const make = (response: Response) =>
      createHttpClient({
        name: 't',
        fetchImpl: () => Promise.resolve(response),
        sleep: noSleep,
        retries: 0,
      });
    const schema = z.object({ id: z.number() });
    await expect(make(respond(404)).json({ url: 'https://x.test' }, schema)).rejects.toMatchObject({
      code: 'UPSTREAM_FAILED',
      details: { status: 404 },
    });
    await expect(
      make(new Response('not json', { status: 200 })).json({ url: 'https://x.test' }, schema),
    ).rejects.toMatchObject({ details: { reason: 'invalid-json' } });
    await expect(
      make(respond(200, { id: 'x' })).json({ url: 'https://x.test' }, schema),
    ).rejects.toMatchObject({
      details: { reason: 'unexpected-shape' },
    });
    const noBaseFetch = vi.fn<typeof fetch>().mockResolvedValue(respond(200));
    const noBase = createHttpClient({ name: 't', fetchImpl: noBaseFetch });
    await expect(noBase.request({ url: '/relative' })).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(noBaseFetch).not.toHaveBeenCalled();
    expect(noBase.circuitState()).toBe('closed');
  });
});

describe('logger', () => {
  it('redacts secrets and credentials', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    const logger = pino({ redact: { paths: [...REDACT_PATHS], censor: '[redacted]' } }, sink);
    logger.info({
      req: {
        headers: { cookie: 'sid=1', authorization: 'Bearer x', 'cf-connecting-ip': '1.2.3.4' },
      },
      user: { password: 'hunter22', totpSecret: 'ABC' },
      token: 'abc',
    });
    const output = lines.join('');
    expect(output).not.toContain('hunter22');
    expect(output).not.toContain('Bearer x');
    expect(output).not.toContain('1.2.3.4');
    expect(output).not.toContain('"abc"');
    expect(output).toContain('[redacted]');
    const app = createLogger({ app: 'api', level: 'silent', version: 'test' });
    expect(app.level).toBe('silent');
  });
});
