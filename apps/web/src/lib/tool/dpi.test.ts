import { describe, expect, it, vi } from 'vitest';
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import { getTool } from '@formtools/shared/tools';
import type { DensityChange } from '@formtools/tool-engine/image/dpi';
import { imageResult } from '@/test/tool-results';
import {
  convertedOutput,
  dpiDefaults,
  dpiView,
  planDpi,
  rewrittenOutput,
  type DpiDefaults,
} from './dpi';
import { workspaceText } from './page-text';
import { createWorkspaceText } from './text';

vi.mock('next-intl/server', () => import('@/test/intl'));

function toolDefaults(): DpiDefaults {
  const { defaults } = getTool('change-image-dpi');
  if (defaults.engine !== 'image-dpi') throw new Error('The DPI tool has another engine');
  return defaults;
}

describe('change image DPI', () => {
  it('starts from the tool’s DPI and saves other formats as JPG with it', () => {
    expect(dpiDefaults(toolDefaults())).toEqual({ dpi: '300' });
    expect(planDpi({ dpi: '200' }, 0.9)).toEqual({
      ok: true,
      dpi: 200,
      conversion: {
        crop: null,
        width: null,
        height: null,
        fit: 'fill',
        format: 'jpeg',
        range: null,
        quality: 0.9,
        lockDimensions: true,
        allowUpscale: false,
        dpi: 200,
        background: 'white',
      },
    });
  });

  it('says what to fix', () => {
    expect(planDpi({ dpi: '' }, 0.9)).toEqual({
      ok: false,
      problems: { dpi: { kind: 'required' } },
    });
    expect(planDpi({ dpi: '20' }, 0.9)).toEqual({
      ok: false,
      problems: {
        dpi: {
          kind: 'range',
          min: IMAGE_OUTPUT_LIMITS.minDpi,
          max: IMAGE_OUTPUT_LIMITS.maxDpi,
          whole: true,
        },
      },
    });
  });

  it('tells what the original stated, or why the file is now a JPG', async () => {
    const text = createWorkspaceText(await workspaceText('en'));
    const result = imageResult();
    const change: DensityChange = {
      bytes: result.bytes,
      kind: 'jpeg',
      previous: { x: 72, y: 72 },
      verdict: result.verdict,
    };
    const rewritten = rewrittenOutput(change, 'change-image-dpi');
    expect(rewritten).toMatchObject({
      name: 'change-image-dpi-200x230-30kb.jpg',
      dpi: 300,
      origin: { kind: 'rewritten', previous: { x: 72, y: 72 } },
    });
    expect(dpiView(rewritten, text).notices).toEqual(['The original file stated 72 DPI.']);
    const uneven = rewrittenOutput({ ...change, previous: { x: 72, y: 96 } }, 'change-image-dpi');
    expect(dpiView(uneven, text).notices).toEqual(['The original file stated 72 × 96 DPI.']);
    const none = rewrittenOutput({ ...change, previous: null }, 'change-image-dpi');
    expect(dpiView(none, text).notices).toEqual(['The original file stated no DPI.']);
    const converted = convertedOutput({ ...result, notices: [] }, 'change-image-dpi');
    expect(dpiView(converted, text).notices).toEqual([text.messages.notices.dpi.converted]);
  });
});
