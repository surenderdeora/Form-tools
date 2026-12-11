import { describe, expect, it } from 'vitest';
import type { PresetSpec, PublicPreset } from '@formtools/shared/schemas/presets';
import {
  fileKindsOf,
  firstThatFits,
  fittingTitle,
  otherPresets,
  presetFileTool,
  presetOfPage,
} from './preset-page';

/** Fictional presets: the tests are about the pages, never about real exams or passports. */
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
    background: null,
    notes: null,
    ...overrides,
  };
}

function preset(overrides: Partial<PublicPreset>): PublicPreset {
  return {
    slug: 'example-exam',
    kind: 'exam',
    country: null,
    name: { en: 'Example Exam' },
    conductingBody: { en: 'Example Board' },
    specs: [spec({ maxKb: 50 })],
    rejectionReasons: [],
    faqs: [],
    sourceUrl: 'https://example.org/notice',
    sourceTitle: 'Example notice',
    verifiedOn: '2026-12-01',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const EXAM = preset({});
const PASSPORT = preset({ slug: 'example-passport', kind: 'passport', country: 'ZZ' });
const VISA = preset({ slug: 'example-visa', kind: 'visa', country: 'ZZ' });
const ANY_TOOL = (): boolean => true;

describe('preset pages (ADR-0071)', () => {
  it('show a published preset only under its own hub', () => {
    const presets = [EXAM, PASSPORT, VISA];
    expect(presetOfPage(presets, 'exams', 'example-exam')).toBe(EXAM);
    expect(presetOfPage(presets, 'passport-visa-photo', 'example-visa')).toBe(VISA);
    expect(presetOfPage(presets, 'passport-visa-photo', 'example-exam')).toBeNull();
    expect(presetOfPage(presets, 'exams', 'example-passport')).toBeNull();
    expect(presetOfPage(presets, 'exams', 'unknown-exam')).toBeNull();
  });

  it('make each file with the first tool that can make it', () => {
    const tool = (of: PresetSpec, from: PublicPreset = EXAM) => presetFileTool(of, from, ANY_TOOL);
    expect(tool(spec({ maxKb: 50, widthPx: 200, heightPx: 230 }))).toBe('photo-resizer');
    expect(tool(spec({ kind: 'signature', maxKb: 20 }))).toBe('signature-resizer');
    expect(tool(spec({ kind: 'thumb-impression', maxKb: 20 }))).toBe('signature-resizer');
    expect(tool(spec({ kind: 'handwritten-declaration', maxKb: 50 }))).toBe('signature-resizer');
    expect(tool(spec({ kind: 'document', formats: ['pdf'], maxKb: 300 }))).toBe('compress-pdf');
    expect(tool(spec({ kind: 'document', maxKb: 300 }))).toBe('resize-image-to-kb');
    expect(tool(spec({ kind: 'document', minKb: 100 }))).toBe('increase-image-size-kb');
    // A passport or visa photo goes to the passport photo maker when its size can be made.
    const passportPhoto = spec({ maxKb: 240, widthPx: 600, heightPx: 600 });
    expect(tool(passportPhoto, PASSPORT)).toBe('passport-photo-maker');
    expect(tool(spec({ widthMm: 35, heightMm: 45 }), VISA)).toBe('passport-photo-maker');
    expect(tool(passportPhoto, EXAM)).toBe('photo-resizer');
    const huge = spec({ maxKb: 240, widthMm: 500, heightMm: 500, dpi: 1200 });
    expect(tool(huge, PASSPORT)).toBe('photo-resizer');
  });

  it('leave a file without a tool when none can make it, or none is usable', () => {
    expect(presetFileTool(spec({ kind: 'document', formats: ['pdf'] }), EXAM, ANY_TOOL)).toBeNull();
    expect(presetFileTool(spec({ widthPx: 200, heightPx: 230 }), EXAM, ANY_TOOL)).toBeNull();
    const photo = spec({ maxKb: 240, widthPx: 600, heightPx: 600 });
    expect(presetFileTool(photo, PASSPORT, (tool) => tool !== 'passport-photo-maker')).toBe(
      'photo-resizer',
    );
    expect(presetFileTool(photo, PASSPORT, () => false)).toBeNull();
  });

  it('name each kind of file once, in the order the preset asks for them', () => {
    const many = preset({
      specs: [
        spec({ maxKb: 50 }),
        spec({ kind: 'signature', maxKb: 20 }),
        spec({ maxKb: 50 }),
        spec({ kind: 'document', formats: ['pdf'], maxKb: 300 }),
      ],
    });
    expect(fileKindsOf(many)).toEqual(['photo', 'signature', 'document']);
  });

  it('keep titles within the limit by naming fewer kinds of file', () => {
    const title = (kinds: readonly string[]) => `Example Exam ${kinds.join(', ')} size`;
    const kinds = ['photo', 'signature', 'document'] as const;
    expect(fittingTitle(kinds, title, 'Example Exam', 60)).toBe(
      'Example Exam photo, signature, document size',
    );
    expect(fittingTitle(kinds, title, 'Example Exam', 40)).toBe(
      'Example Exam photo, signature size',
    );
    expect(fittingTitle(kinds, title, 'Example Exam', 20)).toBe('Example Exam');
    expect(firstThatFits(['a long description', 'short'], 10)).toBe('short');
    expect(firstThatFits(['a long description', 'still too long'], 5)).toBe('still too long');
  });

  it('link the other presets of the hub, the most recently updated first', () => {
    const older = preset({ slug: 'older-exam', updatedAt: '2026-10-01T00:00:00.000Z' });
    const newer = preset({ slug: 'newer-exam', updatedAt: '2026-12-05T00:00:00.000Z' });
    const presets = [EXAM, older, PASSPORT, newer, VISA];
    expect(otherPresets(presets, EXAM, 10).map((other) => other.slug)).toEqual([
      'newer-exam',
      'older-exam',
    ]);
    expect(otherPresets(presets, EXAM, 1).map((other) => other.slug)).toEqual(['newer-exam']);
    expect(otherPresets(presets, PASSPORT, 10).map((other) => other.slug)).toEqual([
      'example-visa',
    ]);
  });
});
