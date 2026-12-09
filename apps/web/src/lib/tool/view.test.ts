import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@formtools/shared/errors';
import type { ImageResult } from '@formtools/tool-engine/image/pipeline';
import type { ImageCheck } from '@formtools/tool-engine/image/verdict';
import type { PdfCheck } from '@formtools/tool-engine/pdf/verdict';
import { imageBlobs, imageView, toImageOutput, type ImageOutput } from './image-output';
import { BlobSlot, objectUrl, revokeObjectUrl } from './object-urls';
import { workspaceText } from './page-text';
import type { QueueItem } from './queue';
import { createWorkspaceText, problemText, type WorkspaceText } from './text';
import { requirementText, verdictLine, verdictParts } from './verdict';
import { sizeFacts, statusText } from './view';

vi.mock('next-intl/server', () => import('@/test/intl'));

async function englishText(): Promise<WorkspaceText> {
  return createWorkspaceText(await workspaceText('en'));
}

function imageResult(overrides: Partial<ImageResult['verdict']['info']> = {}): ImageResult {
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

function item(overrides: Partial<QueueItem<ImageOutput>>): QueueItem<ImageOutput> {
  return {
    id: 'file-1',
    file: new File([new Uint8Array(4)], 'photo.jpg', { type: 'image/jpeg' }),
    status: 'waiting',
    progress: null,
    output: null,
    error: null,
    key: null,
    ...overrides,
  };
}

describe('workspace texts', () => {
  it('fill messages, write numbers the locale’s way and explain every tool error', async () => {
    const text = await englishText();
    expect(text.number(1234.56)).toBe('1,234.6');
    expect(text.format(text.messages.queue.count, { count: 3 })).toBe('3 files');
    expect(text.error(new AppError('FILE_TOO_LARGE', { sizeMb: 31.2, maxMb: 30 }))).toBe(
      'This file is 31.2 MB, which is over the 30 MB limit. Choose a smaller file, or compress it first.',
    );
    // Errors that name a file say which one.
    expect(text.error(new AppError('PDF_CORRUPT', { fileNumber: 2 }))).toMatch(/^File 2: /u);
    // Codes that are not the tools' own read as a failed run.
    expect(text.error(new AppError('INTERNAL'))).toBe(text.errors.PROCESSING_FAILED);
    const hindi = createWorkspaceText(await workspaceText('hi'));
    expect(hindi.format(hindi.messages.queue.count, { count: 1 })).toMatch(/^1 /u);
  });

  it('say what is wrong with a setting and the values that fix it', async () => {
    const text = await englishText();
    expect(problemText(text, { kind: 'required' })).toBe('Enter a number.');
    expect(problemText(text, { kind: 'range', min: 0.1, max: 100_000, whole: false })).toBe(
      'Enter a number from 0.1 to 1,00,000.',
    );
    expect(problemText(text, { kind: 'range', min: 50, max: 1200, whole: true })).toBe(
      'Enter a whole number from 50 to 1,200.',
    );
    expect(problemText(text, { kind: 'minAboveMax', minBytes: 51_200, maxBytes: 50_000 })).toMatch(
      /51,200 bytes.*50,000 bytes/u,
    );
    expect(problemText(text, { kind: 'dpiForUnit' })).toBe(text.messages.problems.dpiForUnit);
    expect(problemText(text, { kind: 'pixels', pixels: 12_000, max: 10_000 })).toMatch(
      /12,000 pixels.*10,000/u,
    );
  });
});

describe('verdict line', () => {
  it('merges width and height into one part where the first of them was checked', () => {
    const parts = verdictParts(imageResult().verdict.checks);
    expect(parts.map((part) => part.requirement.kind)).toEqual(['format', 'bytes', 'pixels']);
    expect(parts[2]).toEqual({
      ok: true,
      requirement: { kind: 'pixels', width: 200, height: 230 },
    });
  });

  it('states minimums in 1024-byte KB and maximums in 1000-byte KB, never overstated', async () => {
    const text = await englishText();
    const [bytes] = verdictParts([
      { kind: 'bytes', ok: true, expected: { minBytes: 20_480, maxBytes: 50_000 }, actual: 1 },
    ]);
    expect(bytes === undefined ? '' : requirementText(text, bytes.requirement)).toBe('20–50 KB');
    const [maxOnly] = verdictParts([
      { kind: 'bytes', ok: true, expected: { minBytes: 0, maxBytes: 20_999 }, actual: 1 },
    ]);
    expect(maxOnly === undefined ? '' : requirementText(text, maxOnly.requirement)).toBe(
      '≤ 20.9 KB',
    );
  });

  it('lists everything that passed, or only what failed', async () => {
    const text = await englishText();
    const passed = verdictParts(imageResult().verdict.checks);
    expect(verdictLine(text, passed)).toBe('Meets JPG · 20–50 KB · 200 × 230 px');
    const failed = verdictParts([
      { kind: 'width', ok: false, expected: 200, actual: 199 },
      { kind: 'dpi', ok: true, expected: 300, actual: { x: 300, y: 300 } },
    ]);
    expect(verdictLine(text, failed)).toBe("Doesn't meet 200 px wide");
    expect(verdictLine(text, [])).toBe('');
    const pdf: PdfCheck[] = [{ kind: 'pages', ok: true, expected: 3, actual: 3 }];
    expect(verdictLine(text, verdictParts(pdf))).toBe('Meets 3 pages');
    const tall = verdictParts([{ kind: 'height', ok: true, expected: 60, actual: 60 }]);
    expect(verdictLine(text, tall)).toBe('Meets 60 px tall');
    const dpi = verdictParts([{ kind: 'dpi', ok: true, expected: 200, actual: null }]);
    expect(verdictLine(text, dpi)).toBe('Meets 200 DPI');
  });
});

describe('image results', () => {
  it('become a named Blob with the facts the engine read back', async () => {
    const output = toImageOutput(imageResult(), 'photo-resizer');
    expect(output.name).toBe('photo-resizer-200x230-30kb.jpg');
    expect(output.dpi).toBe(300);
    expect(output.blob.size).toBe(30_000);
    expect(imageBlobs(output)).toEqual([output.blob]);
    expect(toImageOutput(imageResult({ density: { x: 72, y: 96 } }), 'x').dpi).toBeNull();
    expect(toImageOutput(imageResult({ density: null }), 'x').dpi).toBeNull();

    const text = await englishText();
    const view = imageView(output, text);
    expect(view.files).toEqual([{ blob: output.blob, name: output.name }]);
    expect(view.preview).toBe(output.blob);
    expect(view.facts).toEqual(['29.3 KB', '30,000 bytes', '200 × 230 px', '300 DPI', 'JPG']);
    expect(view.notices).toEqual([
      'To fit the size limit, the picture was made smaller: 200 × 230 px.',
    ]);
    expect(sizeFacts(text, 1024)).toEqual(['1 KB', '1,024 bytes']);
    const plain = imageView({ ...output, dpi: null, notices: ['upscaled'] }, text);
    expect(plain.facts).not.toContain('300 DPI');
    expect(plain.notices).toEqual([text.messages.notices.image.upscaled]);
  });
});

describe('status line for screen readers', () => {
  it('says what is processing, ready, failed or waiting for the settings', async () => {
    const text = await englishText();
    const output = toImageOutput(imageResult(), 'resize-image-to-kb');
    expect(statusText(text, [item({ status: 'processing' })], imageView, true)).toBe('Processing…');
    expect(statusText(text, [item({})], imageView, false)).toBe(text.messages.problems.summary);
    expect(statusText(text, [item({ status: 'done', output })], imageView, true)).toBe(
      'photo.jpg is ready. Meets JPG · 20–50 KB · 200 × 230 px',
    );
    const failed = item({ status: 'failed', error: new AppError('FILE_CORRUPT') });
    expect(statusText(text, [failed], imageView, true)).toBe(text.errors.FILE_CORRUPT);
    expect(statusText(text, [item({})], imageView, true)).toBe('');
    expect(
      statusText(
        text,
        [item({ status: 'done', output }), item({ id: 'b', status: 'done', output }), failed],
        imageView,
        true,
      ),
    ).toBe("2 files are ready. 1 file couldn't be processed.");
  });
});

describe('object URLs', () => {
  it('make one URL per Blob and revoke it once, holding one Blob at a time in a slot', () => {
    const created: string[] = [];
    const revoked: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      created.push(`blob:${String(created.length)}`);
      return created.at(-1) ?? '';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
      revoked.push(url);
    });
    const first = new Blob(['a']);
    const second = new Blob(['b']);
    expect(objectUrl(first)).toBe(objectUrl(first));
    revokeObjectUrl(first);
    revokeObjectUrl(first);
    expect(revoked).toEqual(['blob:0']);

    const slot = new BlobSlot();
    slot.hold(second);
    objectUrl(second);
    slot.hold(second);
    expect(revoked).toEqual(['blob:0']);
    slot.hold(first);
    expect(revoked).toEqual(['blob:0', 'blob:1']);
    objectUrl(first);
    slot.release();
    slot.release();
    expect(revoked).toEqual(['blob:0', 'blob:1', 'blob:2']);
    vi.restoreAllMocks();
  });
});
