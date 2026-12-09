import { FILE_LIMIT_DEFAULTS } from '@formtools/shared/constants';
import { beforeAll, describe, expect, it } from 'vitest';
import { inspectImage } from '../image/inspect';
import { FIXTURES } from '../test-support/fixtures';
import { readFixture } from '../test-support/node';
import { prepareTask, runTask } from './tasks';

const IMAGE_LIMIT = FILE_LIMIT_DEFAULTS.imageMaxBytes;
const PDF_LIMIT = FILE_LIMIT_DEFAULTS.pdfMaxBytesDesktop;

function ignoreProgress(): void {
  // These tasks are checked for their results only.
}

describe('the task table', () => {
  // The first import of the PDF engine (pdf-lib) took 10 s once while every package's tests and
  // the browser tests ran at once. These tests check what tasks do, not how fast their code loads.
  beforeAll(async () => {
    await prepareTask('pdfMerge');
  }, 60_000);

  it('runs a task and hands back its value', async () => {
    const file = readFixture(FIXTURES.photo);
    const outcome = await runTask('dpi', { file, dpi: 240, maxBytes: IMAGE_LIMIT }, ignoreProgress);
    if (!outcome.ok) throw new Error(`dpi failed: ${outcome.error.code}`);
    const inspected = inspectImage(outcome.value.bytes);
    if (!inspected.ok) throw inspected.error;
    expect(inspected.value.density).toMatchObject({ x: 240, y: 240 });
  });

  it('hands back an engine error as its code and details', async () => {
    const file = readFixture(FIXTURES.pdfSingle);
    expect(await runTask('dpi', { file, dpi: 300, maxBytes: IMAGE_LIMIT }, ignoreProgress)).toEqual(
      { ok: false, error: { code: 'FILE_TYPE_UNSUPPORTED', details: { accepted: 'JPG, PNG' } } },
    );
  });

  it('checks a file against requirements without changing it', async () => {
    const file = readFixture(FIXTURES.density);
    const requirements = { formats: null, range: null, width: null, height: null, dpi: 200 };
    expect(
      await runTask('check', { file, requirements, maxBytes: IMAGE_LIMIT }, ignoreProgress),
    ).toMatchObject({
      ok: true,
      value: {
        ok: false,
        info: { kind: 'jpeg', density: { x: 300, y: 300 } },
        checks: [{ kind: 'dpi', ok: false, expected: 200 }],
      },
    });
  });

  it('passes on the progress of a task that has steps', async () => {
    const progress: [number, number][] = [];
    const files = [FIXTURES.pdfSingle, FIXTURES.pdfMultipage, FIXTURES.pdfSingle].map(readFixture);
    const outcome = await runTask('pdfMerge', { files, maxBytes: PDF_LIMIT }, (done, total) => {
      progress.push([done, total]);
    });
    expect(outcome).toMatchObject({ ok: true, value: { verdict: { ok: true, pageCount: 5 } } });
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('loads the code of a task ahead of time', async () => {
    await expect(prepareTask('zip')).resolves.toBeUndefined();
    const entries = [{ name: 'a.jpg', bytes: new Uint8Array([1]) }];
    expect(await runTask('zip', { entries }, ignoreProgress)).toMatchObject({ ok: true });
  });
});
