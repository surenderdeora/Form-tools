import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import { getTool, PRESET_PAGE_BY_SLUG, type ToolSlug } from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb } from '@formtools/shared/units';
import {
  parseDecimal,
  readFieldQuery,
  readNumberField,
  settingsKey,
  visibleProblems,
  writeFieldQuery,
  type FieldProblem,
} from './fields';
import {
  IMAGE_TARGET_FIELDS,
  imageTargetDefaults,
  planImageTarget,
  type ImageTargetDefaults,
  type ImageTargetSettings,
} from './image-target';

function defaultsOf(slug: ToolSlug): ImageTargetDefaults {
  const { defaults } = getTool(slug);
  if (defaults.engine !== 'image-target-size') throw new Error(`${slug} aims at no size`);
  return defaults;
}

const RESIZE = imageTargetDefaults(defaultsOf('resize-image-to-kb'), null);
const PHOTO = imageTargetDefaults(defaultsOf('photo-resizer'), null);

describe('numbers as people type them', () => {
  it('reads digits with a decimal point and ignores spaces and group commas', () => {
    expect(parseDecimal(' 50 ')).toBe(50);
    expect(parseDecimal('1,000')).toBe(1000);
    expect(parseDecimal('2.5')).toBe(2.5);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('3.')).toBe(3);
    for (const text of ['', '-1', '1e3', '0x10', 'ten', '1.2.3', 'Infinity']) {
      expect(parseDecimal(text), text).toBeNull();
    }
  });

  it('accept an empty field and refuse numbers outside the field’s range', () => {
    const dpi = IMAGE_TARGET_FIELDS.dpi;
    expect(readNumberField(dpi, '  ')).toEqual({ ok: true, value: null });
    expect(readNumberField(dpi, '300')).toEqual({ ok: true, value: 300 });
    const problem = { kind: 'range', min: 50, max: 1200, whole: true };
    expect(readNumberField(dpi, '300.5')).toEqual({ ok: false, problem });
    expect(readNumberField(dpi, '1201')).toEqual({ ok: false, problem });
    expect(readNumberField(dpi, 'abc')).toEqual({ ok: false, problem });
  });
});

describe('settings in the address', () => {
  it('take usable values from the query and ignore the rest', () => {
    const query = new URLSearchParams(
      'max=20&min=10&w=200&h=abc&unit=cm&fmt=gif&dpi=300&exact=1&enlarge=x&fit=contain&utm_source=x',
    );
    expect(readFieldQuery(IMAGE_TARGET_FIELDS, query, RESIZE)).toEqual({
      ...RESIZE,
      maxKb: '20',
      minKb: '10',
      width: '200',
      unit: 'cm',
      dpi: '300',
      lockDimensions: true,
      fit: 'contain',
    });
  });

  it('write only what differs from the page’s defaults, keeping other parameters', () => {
    const settings: ImageTargetSettings = {
      ...RESIZE,
      maxKb: ' 20 ',
      width: 'abc',
      allowUpscale: true,
    };
    const query = writeFieldQuery(
      IMAGE_TARGET_FIELDS,
      settings,
      RESIZE,
      new URLSearchParams('utm_source=x&max=99&h=5'),
    );
    expect(query.toString()).toBe('utm_source=x&max=20&enlarge=1');
  });

  it('write an emptied field as an empty parameter, so a link opens it empty', () => {
    const settings: ImageTargetSettings = { ...PHOTO, minKb: ' ', height: '' };
    const query = writeFieldQuery(IMAGE_TARGET_FIELDS, settings, PHOTO, new URLSearchParams());
    expect(query.toString()).toBe('min=&h=');
    expect(readFieldQuery(IMAGE_TARGET_FIELDS, query, PHOTO)).toEqual({
      ...PHOTO,
      minKb: '',
      height: '',
    });
    // Nothing is written for a value that only differs from the default by spaces.
    expect(
      writeFieldQuery(
        IMAGE_TARGET_FIELDS,
        { ...PHOTO, maxKb: ' 50 ' },
        PHOTO,
        new URLSearchParams(),
      ).toString(),
    ).toBe('');
  });

  it('read back what they wrote (property)', () => {
    const number = (max: number) =>
      fc.oneof(fc.constant(''), fc.integer({ min: 1, max }).map(String));
    const settings = fc.record({
      maxKb: number(100_000),
      minKb: number(100_000),
      width: number(10_000),
      height: number(10_000),
      unit: fc.constantFrom(...IMAGE_TARGET_FIELDS.unit.options),
      format: fc.constantFrom(...IMAGE_TARGET_FIELDS.format.options),
      dpi: fc.oneof(fc.constant(''), fc.integer({ min: 50, max: 1200 }).map(String)),
      lockDimensions: fc.boolean(),
      allowUpscale: fc.boolean(),
      fit: fc.constantFrom(...IMAGE_TARGET_FIELDS.fit.options),
    });
    fc.assert(
      fc.property(settings, fc.constantFrom(RESIZE, PHOTO), (values, defaults) => {
        const query = writeFieldQuery(IMAGE_TARGET_FIELDS, values, defaults, new URLSearchParams());
        const read = readFieldQuery(IMAGE_TARGET_FIELDS, query, defaults);
        // Every usable value comes back, empty fields included, whatever the page's defaults.
        expect(read).toEqual(values);
        expect(settingsKey(IMAGE_TARGET_FIELDS, read)).toBe(
          settingsKey(IMAGE_TARGET_FIELDS, values),
        );
      }),
    );
  });
});

describe('problems the fields show (ADR-0066)', () => {
  const required: FieldProblem = { kind: 'required' };
  const range: FieldProblem = { kind: 'range', min: 1, max: 10, whole: true };

  it('appear once typing pauses and go with the keystroke that fixes them', () => {
    const both = { ok: false, problems: { a: required } } as const;
    expect(visibleProblems(both, both)).toEqual({ a: required });
    // Typed a moment ago: not shown until the settings settle.
    expect(visibleProblems({ ok: true }, both)).toEqual({});
    // Fixed by the last keystroke: gone at once.
    expect(visibleProblems(both, { ok: true })).toEqual({});
  });

  it('show only what both readings have, in the wording of the fields as typed', () => {
    const wider: FieldProblem = { kind: 'range', min: 1, max: 20, whole: true };
    expect(
      visibleProblems(
        { ok: false, problems: { a: required, b: range } },
        { ok: false, problems: { b: wider, c: required } },
      ),
    ).toEqual({ b: wider });
  });
});

describe('the image tools that aim at a size', () => {
  it('start from the tool’s defaults, or from the page’s size preset', () => {
    expect(imageTargetDefaults(defaultsOf('photo-resizer'), null)).toMatchObject({
      maxKb: '50',
      minKb: '20',
      width: '200',
      height: '230',
      lockDimensions: true,
    });
    const twentyKb = PRESET_PAGE_BY_SLUG.get('resize-image-to-20kb') ?? null;
    expect(imageTargetDefaults(defaultsOf('resize-image-to-kb'), twentyKb)).toMatchObject({
      maxKb: '20',
      minKb: '',
      width: '',
      lockDimensions: false,
    });
    const pixels = PRESET_PAGE_BY_SLUG.get('resize-image-to-600x600-pixels') ?? null;
    expect(imageTargetDefaults(defaultsOf('photo-resizer'), pixels)).toMatchObject({
      maxKb: '50',
      minKb: '',
      width: '600',
      height: '600',
      lockDimensions: true,
      allowUpscale: true,
    });
  });

  it('make the engine job with the strictest byte range of both KB readings', () => {
    const plan = planImageTarget(
      { ...RESIZE, maxKb: '50', minKb: '20', width: '200', height: '230', dpi: '300' },
      'shrink',
    );
    expect(plan).toEqual({
      ok: true,
      range: { minBytes: 20_480, maxBytes: 50_000 },
      job: {
        crop: null,
        width: 200,
        height: 230,
        fit: 'cover',
        format: 'jpeg',
        range: { minBytes: 20_480, maxBytes: 50_000 },
        quality: 1,
        lockDimensions: false,
        allowUpscale: false,
        dpi: 300,
        background: 'white',
      },
    });
    const free = planImageTarget({ ...RESIZE, lockDimensions: true }, 'shrink');
    expect(free.ok && free.job.lockDimensions).toBe(false);
  });

  it('convert sizes in cm, mm and inches with the DPI', () => {
    const plan = planImageTarget(
      { ...RESIZE, width: '3.5', height: '4.5', unit: 'cm', dpi: '300' },
      'shrink',
    );
    expect(plan.ok && [plan.job.width, plan.job.height]).toEqual([413, 531]);
    expect(planImageTarget({ ...RESIZE, width: '2', unit: 'in' }, 'shrink')).toEqual({
      ok: false,
      problems: { dpi: { kind: 'dpiForUnit' } },
    });
    expect(planImageTarget({ ...RESIZE, width: '40', unit: 'in', dpi: '300' }, 'shrink')).toEqual({
      ok: false,
      problems: { width: { kind: 'pixels', pixels: 12_000, max: IMAGE_OUTPUT_LIMITS.maxSide } },
    });
    expect(
      planImageTarget({ ...RESIZE, height: '0.01', unit: 'mm', dpi: '50' }, 'shrink'),
    ).toMatchObject({ ok: false, problems: { height: { kind: 'pixels', pixels: 0 } } });
  });

  it('say what to fix', () => {
    expect(planImageTarget({ ...RESIZE, maxKb: '' }, 'shrink')).toEqual({
      ok: false,
      problems: { maxKb: { kind: 'required' } },
    });
    expect(planImageTarget({ ...RESIZE, minKb: '' }, 'grow')).toMatchObject({
      ok: false,
      problems: { minKb: { kind: 'required' } },
    });
    expect(planImageTarget({ ...RESIZE, maxKb: '50', minKb: '49' }, 'shrink')).toEqual({
      ok: false,
      problems: {
        minKb: { kind: 'minAboveMax', minBytes: minBytesForKb(49), maxBytes: maxBytesForKb(50) },
      },
    });
    expect(planImageTarget({ ...RESIZE, width: '200.5', maxKb: 'x' }, 'shrink')).toEqual({
      ok: false,
      problems: {
        maxKb: { kind: 'range', min: 0.1, max: 100_000, whole: false },
        width: { kind: 'range', min: 1, max: IMAGE_OUTPUT_LIMITS.maxSide, whole: true },
      },
    });
  });
});
