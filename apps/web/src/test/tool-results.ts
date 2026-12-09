/**
 * Engine results for tests of the workspaces' views: a 200 × 230 px JPEG of 30,000 bytes at
 * 300 DPI that meets its requirements and was made smaller to reach its size limit.
 */
import type { ImageResult } from '@formtools/tool-engine/image/pipeline';
import type { ImageCheck } from '@formtools/tool-engine/image/verdict';

export function imageResult(overrides: Partial<ImageResult['verdict']['info']> = {}): ImageResult {
  const checks: ImageCheck[] = [
    { kind: 'format', ok: true, expected: ['jpeg'], actual: 'jpeg' },
    { kind: 'bytes', ok: true, expected: { minBytes: 20_480, maxBytes: 50_000 }, actual: 30_000 },
    { kind: 'width', ok: true, expected: 200, actual: 200 },
    { kind: 'height', ok: true, expected: 230, actual: 230 },
  ];
  return {
    bytes: new Uint8Array(30_000),
    format: 'jpeg',
    mime: 'image/jpeg',
    size: { width: 200, height: 230 },
    verdict: {
      ok: true,
      checks,
      info: {
        kind: 'jpeg',
        mime: 'image/jpeg',
        bytes: 30_000,
        width: 200,
        height: 230,
        orientation: 1,
        density: { x: 300, y: 300 },
        hasAlpha: false,
        colorModel: 'color',
        progressive: false,
        animated: false,
        hasMetadata: false,
        ...overrides,
      },
    },
    notices: ['resized'],
  };
}
