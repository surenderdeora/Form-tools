import { describe, expect, it } from 'vitest';
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import { getTool } from '@formtools/shared/tools';
import { convertDefaults, planConvert, usesQuality, type ConvertDefaults } from './convert';

function toolDefaults(): ConvertDefaults {
  const { defaults } = getTool('image-converter');
  if (defaults.engine !== 'image-convert') throw new Error('The converter has another engine');
  return defaults;
}

const DEFAULTS = convertDefaults(toolDefaults());

describe('the image converter', () => {
  it('starts from the tool’s format and quality, writing no DPI', () => {
    expect(DEFAULTS).toEqual({ format: 'jpeg', quality: '90', dpi: '' });
  });

  it('converts once at the picture’s own size, keeping transparency where the format can', () => {
    expect(planConvert(DEFAULTS)).toEqual({
      ok: true,
      job: {
        crop: null,
        width: null,
        height: null,
        fit: 'fill',
        format: 'jpeg',
        range: null,
        quality: 0.9,
        lockDimensions: true,
        allowUpscale: false,
        dpi: null,
        background: 'keep',
      },
    });
    const webp = planConvert({ ...DEFAULTS, format: 'webp', quality: '75', dpi: '300' });
    expect(webp.ok && [webp.job.format, webp.job.quality, webp.job.dpi]).toEqual([
      'webp',
      0.75,
      300,
    ]);
  });

  it('ignores the quality for PNG, which is lossless', () => {
    expect(usesQuality('png')).toBe(false);
    expect(planConvert({ ...DEFAULTS, format: 'png', quality: 'x' })).toMatchObject({
      ok: true,
      job: { format: 'png', quality: 1 },
    });
  });

  it('says what to fix', () => {
    expect(planConvert({ ...DEFAULTS, quality: '' })).toEqual({
      ok: false,
      problems: { quality: { kind: 'required' } },
    });
    expect(planConvert({ ...DEFAULTS, quality: '0', dpi: '20' })).toEqual({
      ok: false,
      problems: {
        quality: { kind: 'range', min: 1, max: 100, whole: true },
        dpi: {
          kind: 'range',
          min: IMAGE_OUTPUT_LIMITS.minDpi,
          max: IMAGE_OUTPUT_LIMITS.maxDpi,
          whole: true,
        },
      },
    });
  });
});
