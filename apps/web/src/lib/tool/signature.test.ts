import { describe, expect, it, vi } from 'vitest';
import { SIGNATURE_LIMITS } from '@formtools/shared/constants';
import { getTool, PRESET_PAGE_BY_SLUG } from '@formtools/shared/tools';
import { imageResult } from '@/test/tool-results';
import { workspaceText } from './page-text';
import {
  planSignature,
  signatureDefaults,
  signatureView,
  toSignatureOutput,
  type SignatureDefaults,
} from './signature';
import { createWorkspaceText } from './text';

vi.mock('next-intl/server', () => import('@/test/intl'));

function toolDefaults(): SignatureDefaults {
  const { defaults } = getTool('signature-resizer');
  if (defaults.engine !== 'signature') throw new Error('The signature resizer has another engine');
  return defaults;
}

const DEFAULTS = signatureDefaults(toolDefaults(), null);

describe('the signature resizer', () => {
  it('starts from the tool’s defaults, or from the page’s size preset', () => {
    expect(DEFAULTS).toEqual({
      maxKb: '20',
      minKb: '10',
      width: '140',
      height: '60',
      unit: 'px',
      dpi: '',
      format: 'jpeg',
      threshold: '',
      paddingPx: '6',
    });
    const preset = PRESET_PAGE_BY_SLUG.get('resize-image-to-140x60-pixels') ?? null;
    expect(preset?.tool).toBe('signature-resizer');
    expect(signatureDefaults(toolDefaults(), preset)).toMatchObject({
      maxKb: '20',
      minKb: '',
      width: '140',
      height: '60',
    });
  });

  it('makes the engine job, finding the ink level unless one is given', () => {
    expect(planSignature(DEFAULTS)).toEqual({
      ok: true,
      range: { minBytes: 10_240, maxBytes: 20_000 },
      job: {
        crop: null,
        threshold: null,
        paddingPx: 6,
        width: 140,
        height: 60,
        format: 'jpeg',
        range: { minBytes: 10_240, maxBytes: 20_000 },
        quality: 1,
        dpi: null,
      },
    });
    const chosen = planSignature({ ...DEFAULTS, threshold: '150', paddingPx: '0', dpi: '200' });
    expect(chosen.ok && [chosen.job.threshold, chosen.job.paddingPx, chosen.job.dpi]).toEqual([
      150, 0, 200,
    ]);
  });

  it('says what to fix', () => {
    expect(planSignature({ ...DEFAULTS, threshold: '255', paddingPx: '' })).toEqual({
      ok: false,
      problems: {
        threshold: { kind: 'range', min: 0, max: SIGNATURE_LIMITS.maxThreshold, whole: true },
        paddingPx: { kind: 'required' },
      },
    });
    // The padding must leave room for the ink: at most 29 px on each side of a 60 px height.
    expect(planSignature({ ...DEFAULTS, paddingPx: '30' })).toEqual({
      ok: false,
      problems: { paddingPx: { kind: 'range', min: 0, max: 29, whole: true } },
    });
    expect(planSignature({ ...DEFAULTS, width: '', height: '', paddingPx: '200' }).ok).toBe(true);
    expect(planSignature({ ...DEFAULTS, maxKb: '', minKb: '30' })).toEqual({
      ok: false,
      problems: { maxKb: { kind: 'required' } },
    });
  });

  it('tells which ink level it chose, so people can change it', async () => {
    const text = createWorkspaceText(await workspaceText('en'));
    const found = signatureView(
      toSignatureOutput({ ...imageResult(), threshold: 141, automatic: true }, 'signature-resizer'),
      text,
    );
    expect(found.notices.at(-1)).toBe(
      'The ink level was set automatically to 141. If lines look faint or broken, enter a higher level under “More settings”; if specks or shadows show, enter a lower one.',
    );
    const given = signatureView(
      toSignatureOutput(
        { ...imageResult(), threshold: 141, automatic: false },
        'signature-resizer',
      ),
      text,
    );
    expect(given.notices).toHaveLength(found.notices.length - 1);
    expect(given.files.map((file) => file.name)).toEqual(['signature-resizer-200x230-30kb.jpg']);
  });
});
