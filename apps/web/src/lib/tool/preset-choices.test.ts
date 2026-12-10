import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PRESET_CHOICES } from '@formtools/shared/constants';
import type { PresetSpec, PublicPreset, SpecKind } from '@formtools/shared/schemas/presets';
import { ALL_TOOLS, getTool, type ToolSlug } from '@formtools/shared/tools';
import { maxBytesForKb, minBytesForKb, toPixels } from '@formtools/shared/units';
import { compressPdfDefaults, compressPdfFromPreset, planCompressPdf } from './compress-pdf';
import { imageTargetDefaults, imageTargetFromPreset, planImageTarget } from './image-target';
import {
  choiceSpecOf,
  findPresetChoices,
  followsPreset,
  PRESET_CHOICE_FILTERS,
  PRESET_PICKER_LIMIT,
  presetChoices,
  presetDimensions,
  type PresetChoiceText,
} from './preset-choices';
import { planSignature, signatureDefaults, signatureFromPreset } from './signature';
import { planSizeCheck, SIZE_CHECK_DEFAULTS, sizeCheckFromPreset } from './size-check';

/** Fictional presets: the tests are about the tools, never about real requirements. */
function spec(overrides: Partial<PresetSpec> & Pick<PresetSpec, 'kind'>): PresetSpec {
  return {
    formats: ['jpeg'],
    minKb: null,
    maxKb: null,
    widthPx: null,
    heightPx: null,
    widthMm: null,
    heightMm: null,
    dpi: null,
    background: null,
    notes: null,
    ...overrides,
  };
}

function preset(
  slug: string,
  kind: PublicPreset['kind'],
  specs: PresetSpec[],
  name: PublicPreset['name'] = { en: slug },
): PublicPreset {
  return {
    slug,
    kind,
    country: kind === 'exam' ? null : 'ZZ',
    name,
    conductingBody: { en: 'Example Board', hi: 'उदाहरण बोर्ड' },
    specs,
    rejectionReasons: [],
    faqs: [],
    sourceUrl: 'https://example.org/notice',
    sourceTitle: 'Example notice',
    verifiedOn: '2026-12-01',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

const EXAM = preset(
  'example-exam',
  'exam',
  [
    spec({ kind: 'photo', minKb: 20, maxKb: 50, widthPx: 200, heightPx: 230 }),
    spec({ kind: 'signature', minKb: 10, maxKb: 20, widthPx: 140, heightPx: 60 }),
    spec({ kind: 'thumb-impression', minKb: 20, maxKb: 50, widthMm: 30, heightMm: 30, dpi: 200 }),
    spec({ kind: 'document', formats: ['pdf'], maxKb: 300 }),
  ],
  { en: 'Example Exam', hi: 'नमूना परीक्षा' },
);
const TWO_PHOTOS = preset('two-photos', 'exam', [
  spec({ kind: 'photo', maxKb: 200, widthMm: 35, heightMm: 45 }),
  spec({ kind: 'photo', maxKb: 200, formats: ['jpeg', 'png'] }),
]);
const PASSPORT = preset('example-passport', 'passport', [
  spec({ kind: 'photo', widthPx: 600, heightPx: 600 }),
]);
const VISA = preset('example-visa', 'visa', [spec({ kind: 'photo', widthMm: 35, heightMm: 45 })]);
const ALL = [EXAM, TWO_PHOTOS, PASSPORT, VISA];

const TEXT: PresetChoiceText = {
  locale: 'en',
  specKinds: {
    photo: 'Photo',
    signature: 'Signature',
    'thumb-impression': 'Thumb impression',
    'handwritten-declaration': 'Handwritten declaration',
    document: 'Document',
  },
  label: (name, kind) => `${name} · ${kind}`,
  numbered: (kind, number) => `${kind} ${String(number)}`,
  href: (item) => `/exams/${item.slug}`,
  day: (day) => `day ${day}`,
};

const keysFor = (tool: ToolSlug): string[] =>
  presetChoices(tool, ALL, TEXT).map((choice) => choice.key);

describe('preset choices (ADR-0071)', () => {
  it('exist exactly for the tools whose registry entry offers exam presets', () => {
    for (const tool of ALL_TOOLS) {
      expect(PRESET_CHOICE_FILTERS[tool.slug] !== undefined, tool.slug).toBe(tool.examPresets);
    }
  });

  it('give each tool only the specs it can make', () => {
    expect(keysFor('photo-resizer')).toEqual(['example-exam.1', 'two-photos.1', 'two-photos.2']);
    expect(keysFor('signature-resizer')).toEqual(['example-exam.2', 'example-exam.3']);
    expect(keysFor('resize-image-to-kb')).toEqual([
      'example-exam.1',
      'example-exam.2',
      'example-exam.3',
      'two-photos.1',
      'two-photos.2',
    ]);
    expect(keysFor('increase-image-size-kb')).toEqual([
      'example-exam.1',
      'example-exam.2',
      'example-exam.3',
    ]);
    expect(keysFor('compress-pdf')).toEqual(['example-exam.4']);
    expect(keysFor('image-size-checker')).toHaveLength(7);
    expect(keysFor('passport-photo-maker')).toEqual(['example-passport.1', 'example-visa.1']);
    expect(keysFor('merge-pdf')).toEqual([]);
  });

  it('label, number and sort the choices, and link to the preset page with its date', () => {
    const choices = presetChoices('photo-resizer', ALL, TEXT);
    expect(choices.map((choice) => choice.label)).toEqual([
      'Example Exam · Photo',
      'two-photos · Photo 1',
      'two-photos · Photo 2',
    ]);
    expect(choices[0]).toMatchObject({ href: '/exams/example-exam', verified: 'day 2026-12-01' });
  });

  it('find choices by any locale’s name, the body, the country or the kind, while typing', () => {
    const choices = presetChoices('image-size-checker', ALL, { ...TEXT, locale: 'hi' });
    const found = (query: string) => findPresetChoices(choices, query).map((choice) => choice.key);
    expect(found('example exam sig')).toEqual(['example-exam.2']);
    expect(found('नमूना परीक्षा photo')).toEqual(['example-exam.1']);
    expect(found('thumb')).toEqual(['example-exam.3']);
    expect(found('zz visa')).toEqual(['example-visa.1']);
    expect(found('board signature')).toEqual(['example-exam.2']);
    // Numbers match whole: 2 is not 20.
    expect(found('photo 2')).toEqual(['two-photos.2']);
    expect(found('nothing like it')).toEqual([]);
    expect(found('   ')).toHaveLength(choices.length);
  });

  it('find them by the Hinglish and Hindi words people use for exams and files', () => {
    const choices = presetChoices('image-size-checker', ALL, TEXT);
    const found = (query: string) =>
      findPresetChoices(choices, query)
        .map((choice) => choice.key)
        .sort();
    expect(found('example exam ka hastakshar')).toEqual(['example-exam.2']);
    expect(found('angu')).toEqual(['example-exam.3']);
    expect(found('anguthe ka nishan')).toEqual(['example-exam.3']);
    expect(found('हस्ताक्षर')).toEqual(['example-exam.2']);
    expect(found('pariksha ki photo')).toEqual(['example-exam.1', 'two-photos.1', 'two-photos.2']);
    expect(found('पासपोर्ट')).toEqual(['example-passport.1']);
    expect(found('visa')).toEqual(['example-visa.1']);
  });

  it('list at most the picker’s limit at once', () => {
    const many = Array.from({ length: PRESET_PICKER_LIMIT + 5 }, (_, index) =>
      preset(`exam-${String(index)}`, 'exam', [spec({ kind: 'photo', maxKb: 50 })]),
    );
    const choices = presetChoices('photo-resizer', many, TEXT);
    expect(findPresetChoices(choices, '')).toHaveLength(PRESET_PICKER_LIMIT);
    expect(findPresetChoices(choices, 'photo')).toHaveLength(PRESET_PICKER_LIMIT);
  });
});

describe('the fields a chosen spec sets', () => {
  const choiceSpec = choiceSpecOf;

  it('use pixels when the spec gives them, else mm at its DPI or the fallback DPI', () => {
    expect(
      presetDimensions(choiceSpec(spec({ kind: 'photo', widthPx: 200 })), { dpiFallback: true }),
    ).toEqual({ unit: 'px', width: '200', height: '', dpi: '', exact: false });
    const mm = choiceSpec(spec({ kind: 'photo', widthMm: 35, heightMm: 45 }));
    expect(presetDimensions(mm, { dpiFallback: true })).toEqual({
      unit: 'mm',
      width: '35',
      height: '45',
      dpi: String(PRESET_CHOICES.dpiFallback),
      exact: true,
    });
    // Checking a file needs no pixels, so a size in mm without a DPI is not checked.
    expect(presetDimensions(mm, { dpiFallback: false })).toEqual({
      unit: 'px',
      width: '',
      height: '',
      dpi: '',
      exact: false,
    });
    expect(presetDimensions({ ...mm, dpi: 200 }, { dpiFallback: false })).toMatchObject({
      unit: 'mm',
      dpi: '200',
    });
  });

  it('keep the tool’s own maximum when the spec has none, and its exact pixels when it has both', () => {
    const photo = choiceSpec(spec({ kind: 'photo', widthPx: 600, heightPx: 600 }));
    expect(imageTargetFromPreset(photo)).toEqual({
      minKb: '',
      unit: 'px',
      width: '600',
      height: '600',
      dpi: '',
      lockDimensions: true,
      allowUpscale: true,
      format: 'jpeg',
    });
    const png = choiceSpec(spec({ kind: 'photo', maxKb: 100, formats: ['png'] }));
    expect(imageTargetFromPreset(png)).toMatchObject({ maxKb: '100', format: 'png' });
    expect(imageTargetFromPreset(png)).not.toHaveProperty('lockDimensions');
  });

  it('make the size checker check the formats, sizes and pixels the spec states', () => {
    const both = choiceSpec(spec({ kind: 'photo', formats: ['jpeg', 'png'], maxKb: 50 }));
    expect(sizeCheckFromPreset(both)).toMatchObject({ format: 'jpeg-png', maxKb: '50', minKb: '' });
    const exam = EXAM.specs[0];
    if (exam === undefined) throw new Error('fixture');
    const plan = planSizeCheck(sizeCheckFromPreset(choiceSpec(exam)));
    expect(plan).toEqual({
      ok: true,
      requirements: {
        formats: ['jpeg'],
        range: { minBytes: minBytesForKb(20), maxBytes: maxBytesForKb(50) },
        width: 200,
        height: 230,
        dpi: null,
      },
    });
    expect(SIZE_CHECK_DEFAULTS.format).toBe('any');
  });

  it('put compress PDF under the spec’s limit', () => {
    const document = choiceSpec(spec({ kind: 'document', formats: ['pdf'], maxKb: 300 }));
    const defaults = compressPdfDefaults(compressPdfDefaultsOf(), null);
    expect(planCompressPdf({ ...defaults, ...compressPdfFromPreset(document) })).toEqual({
      ok: true,
      job: { kind: 'target', range: { minBytes: 0, maxBytes: maxBytesForKb(300) } },
    });
  });

  it('are followed until a field changes', () => {
    const fields = imageTargetFromPreset(choiceSpec(spec({ kind: 'photo', maxKb: 50 })));
    const values = { ...imageTargetDefaults(photoDefaultsOf(), null), ...fields };
    expect(followsPreset(values, fields)).toBe(true);
    expect(followsPreset({ ...values, maxKb: '51' }, fields)).toBe(false);
  });

  it('always give the photo and signature tools a plan with the spec’s bytes and pixels', () => {
    const kinds: SpecKind[] = ['photo', 'signature'];
    const realistic = fc
      .record({
        kind: fc.constantFrom(...kinds),
        maxKb: fc.integer({ min: 10, max: 2000 }),
        minShare: fc.option(fc.double({ min: 0, max: 0.9, noNaN: true }), { nil: null }),
        size: fc.oneof(
          fc.record({
            px: fc.tuple(fc.integer({ min: 50, max: 2000 }), fc.integer({ min: 50, max: 2000 })),
          }),
          fc.record({
            mm: fc.tuple(fc.integer({ min: 10, max: 100 }), fc.integer({ min: 10, max: 100 })),
            dpi: fc.option(fc.integer({ min: 72, max: 600 }), { nil: null }),
          }),
        ),
      })
      .map(({ kind, maxKb, minShare, size }) => {
        const minKb = minShare === null ? null : Math.floor(maxKb * minShare) || null;
        return 'px' in size
          ? spec({ kind, maxKb, minKb, widthPx: size.px[0], heightPx: size.px[1] })
          : spec({ kind, maxKb, minKb, widthMm: size.mm[0], heightMm: size.mm[1], dpi: size.dpi });
      });
    fc.assert(
      fc.property(realistic, (item) => {
        const chosen = choiceSpec(item);
        const range = {
          minBytes: item.minKb === null ? 0 : minBytesForKb(item.minKb),
          maxBytes: maxBytesForKb(item.maxKb ?? 0),
        };
        const dpi = item.dpi ?? PRESET_CHOICES.dpiFallback;
        const width = item.widthPx ?? toPixels(item.widthMm ?? 0, 'mm', dpi);
        const height = item.heightPx ?? toPixels(item.heightMm ?? 0, 'mm', dpi);
        if (item.kind === 'photo') {
          const defaults = imageTargetDefaults(photoDefaultsOf(), null);
          const plan = planImageTarget({ ...defaults, ...imageTargetFromPreset(chosen) }, 'shrink');
          expect(plan.ok && plan.range).toEqual(range);
          expect(plan.ok && [plan.job.width, plan.job.height, plan.job.lockDimensions]).toEqual([
            width,
            height,
            true,
          ]);
        } else {
          const defaults = signatureDefaults(signatureDefaultsOf(), null);
          const plan = planSignature({ ...defaults, ...signatureFromPreset(chosen) });
          expect(plan.ok && plan.range).toEqual(range);
          expect(plan.ok && [plan.job.width, plan.job.height]).toEqual([width, height]);
        }
      }),
    );
  });
});

function photoDefaultsOf() {
  const { defaults } = getTool('photo-resizer');
  if (defaults.engine !== 'image-target-size') throw new Error('photo-resizer has another engine');
  return defaults;
}

function compressPdfDefaultsOf() {
  const { defaults } = getTool('compress-pdf');
  if (defaults.engine !== 'pdf-compress') throw new Error('compress-pdf has another engine');
  return defaults;
}

function signatureDefaultsOf() {
  const { defaults } = getTool('signature-resizer');
  if (defaults.engine !== 'signature') throw new Error('signature-resizer has another engine');
  return defaults;
}
