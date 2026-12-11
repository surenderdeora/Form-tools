import { describe, expect, it } from 'vitest';
import { PRESET_CHOICES } from '@formtools/shared/constants';
import type { PresetSpec, PublicPreset } from '@formtools/shared/schemas/presets';
import { getTool } from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb, toPixels } from '@formtools/shared/units';
import { cropKey } from './crop';
import {
  passportKey,
  passportRatio,
  planPassport,
  type PassportCrop,
  type PassportDefaults,
} from './passport';
import { choiceSpecOf, PRESET_CHOICE_FILTERS, type PresetChoice } from './preset-choices';

/** Fictional rules: the tests are about the tool, never about real passports or visas. */
function spec(overrides: Partial<PresetSpec>): PresetSpec {
  return {
    kind: 'photo',
    formats: ['jpeg'],
    minKb: null,
    maxKb: null,
    widthPx: null,
    heightPx: null,
    widthMm: null,
    heightMm: null,
    dpi: null,
    background: 'white',
    notes: null,
    ...overrides,
  };
}

function toolDefaults(): PassportDefaults {
  const { defaults } = getTool('passport-photo-maker');
  if (defaults.engine !== 'passport-photo') throw new Error('The passport tool has another engine');
  return defaults;
}

const DEFAULTS = toolDefaults();

function choice(of: PresetSpec): PresetChoice {
  return {
    key: 'example-passport.1',
    label: 'Example passport · Photo',
    terms: 'example passport photo',
    spec: choiceSpecOf(of),
    href: '/passport-visa-photo/example-passport',
    verified: '2 December 2026',
  };
}

describe('passport photo maker (ADR-0072)', () => {
  it('makes nothing until a passport or visa is chosen', () => {
    expect(planPassport(null, DEFAULTS)).toEqual({ ok: false });
    expect(passportRatio(planPassport(null, DEFAULTS))).toBeNull();
  });

  it('makes the exact pixels and byte range of the rules, enlarging a smaller box', () => {
    const plan = planPassport(
      choiceSpecOf(spec({ widthPx: 600, heightPx: 600, maxKb: 240 })),
      DEFAULTS,
    );
    expect(plan).toEqual({
      ok: true,
      size: { width: 600, height: 600 },
      job: {
        crop: null,
        width: 600,
        height: 600,
        fit: 'cover',
        format: 'jpeg',
        range: { minBytes: 0, maxBytes: maxBytesForKb(240) },
        quality: DEFAULTS.quality,
        lockDimensions: true,
        allowUpscale: true,
        dpi: null,
        background: 'white',
      },
    });
    expect(passportRatio(plan)).toBe(1);
  });

  it('turns millimetres into pixels at the stated DPI, or at the fallback when none is stated', () => {
    const stated = planPassport(
      choiceSpecOf(spec({ widthMm: 35, heightMm: 45, dpi: 600, minKb: 20, maxKb: 300 })),
      DEFAULTS,
    );
    expect(stated).toMatchObject({
      ok: true,
      size: { width: toPixels(35, 'mm', 600), height: toPixels(45, 'mm', 600) },
      job: { dpi: 600, range: { minBytes: minBytesForKb(20), maxBytes: maxBytesForKb(300) } },
    });
    const fallback = planPassport(choiceSpecOf(spec({ widthMm: 35, heightMm: 45 })), DEFAULTS);
    const dpi = PRESET_CHOICES.dpiFallback;
    expect(fallback).toMatchObject({
      ok: true,
      size: { width: toPixels(35, 'mm', dpi), height: toPixels(45, 'mm', dpi) },
      job: { dpi, range: null, quality: DEFAULTS.quality },
    });
    expect(passportRatio(fallback)).toBeCloseTo(toPixels(35, 'mm', dpi) / toPixels(45, 'mm', dpi));
  });

  it('keeps a minimum without a maximum, and a PNG when the rules take only PNG', () => {
    expect(
      planPassport(choiceSpecOf(spec({ widthPx: 300, heightPx: 400, minKb: 15 })), DEFAULTS),
    ).toMatchObject({
      ok: true,
      job: { range: { minBytes: minBytesForKb(15), maxBytes: Number.POSITIVE_INFINITY } },
    });
    expect(
      planPassport(choiceSpecOf(spec({ formats: ['png'], widthPx: 300, heightPx: 400 })), DEFAULTS),
    ).toMatchObject({ ok: true, job: { format: 'png' } });
  });

  it('leaves the box free when the rules fix one side or none', () => {
    const oneSide = planPassport(choiceSpecOf(spec({ widthPx: 500, maxKb: 100 })), DEFAULTS);
    expect(oneSide).toMatchObject({
      ok: true,
      size: null,
      job: { width: 500, height: null, lockDimensions: true },
    });
    expect(passportRatio(oneSide)).toBeNull();
    const none = planPassport(choiceSpecOf(spec({ maxKb: 100 })), DEFAULTS);
    expect(none).toMatchObject({
      ok: true,
      size: null,
      job: { width: null, lockDimensions: false },
    });
  });

  it('is offered only rules whose size it can make', () => {
    const filter = PRESET_CHOICE_FILTERS['passport-photo-maker'];
    if (filter === undefined) throw new Error('The passport tool has no filter');
    const usable = spec({ widthMm: 35, heightMm: 45 });
    // 500 mm at 1200 DPI is 23,622 pixels, far over the largest side the tools make.
    const huge = spec({ widthMm: 500, heightMm: 500, dpi: 1200 });
    expect(filter(usable, presetOf('passport'))).toBe(true);
    expect(filter(usable, presetOf('visa'))).toBe(true);
    expect(filter(usable, presetOf('exam'))).toBe(false);
    expect(filter(huge, presetOf('passport'))).toBe(false);
    expect(filter(spec({ kind: 'signature' }), presetOf('passport'))).toBe(false);
    expect(planPassport(choiceSpecOf(huge), DEFAULTS)).toEqual({ ok: false });
  });

  it('keys a photo by the preset, the turn and the box', () => {
    const chosen = choice(spec({ widthPx: 600, heightPx: 600 }));
    const plan = planPassport(chosen.spec, DEFAULTS);
    const file = new File([], 'me.jpg');
    const view: PassportCrop = {
      file,
      view: {
        upright: { width: 1200, height: 900 },
        turn: 1,
        box: { x: 150, y: 0, width: 900, height: 900 },
      },
    };
    if (view.view === null) throw new Error('The view is missing');
    expect(passportKey(chosen, plan, view)).toBe(cropKey('preset=example-passport.1', view.view));
    expect(passportKey(chosen, plan, { file, view: null })).toBe('preset=example-passport.1&whole');
    expect(passportKey(null, plan, view)).toBeNull();
    expect(passportKey(chosen, plan, null)).toBeNull();
    expect(passportKey(chosen, planPassport(null, DEFAULTS), view)).toBeNull();
  });
});

function presetOf(kind: PublicPreset['kind']): PublicPreset {
  return {
    kind,
    slug: 'example-passport',
    country: 'ZZ',
    name: { en: 'Example passport' },
    conductingBody: { en: 'Example Passport Office' },
    specs: [],
    rejectionReasons: [],
    faqs: [],
    sourceUrl: 'https://example.org/passport-photos',
    sourceTitle: 'Example passport photo rules',
    verifiedOn: '2026-12-02',
    updatedAt: '2026-12-02T00:00:00.000Z',
  };
}
