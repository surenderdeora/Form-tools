import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { IMAGE_OUTPUT_LIMITS } from '@formtools/shared/constants';
import { getTool } from '@formtools/shared/tools';
import { isWithinRange, LENGTH_UNITS } from '@formtools/shared/units';
import { IMAGE_KINDS } from '@formtools/tool-engine/core/detect';
import type { Density } from '@formtools/tool-engine/image/jpeg';
import {
  checkImageFile,
  type ImageCheck,
  type ImageRequirements,
} from '@formtools/tool-engine/image/verdict';
import { convertDefaults, CONVERT_FIELDS, planConvert } from './convert';
import { DPI_FIELDS, dpiDefaults, planDpi } from './dpi';
import { readFieldQuery } from './fields';
import { IMAGE_TARGET_FIELDS, imageTargetDefaults, planImageTarget } from './image-target';
import { workspaceText } from './page-text';
import {
  CHECK_FORMATS,
  fixFor,
  fixToolTable,
  maxKbHolding,
  planSizeCheck,
  SIZE_CHECK_DEFAULTS,
  sizeCheckView,
  type FixTool,
  type FixTools,
  type SizeCheckSettings,
} from './size-check';
import { createWorkspaceText, type WorkspaceText } from './text';
import { statusText } from './view';

vi.mock('next-intl/server', () => import('@/test/intl'));

const FIXTURES = new URL('../../../../../packages/tool-engine/fixtures/', import.meta.url);

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(name, FIXTURES)));
}

const TOOLS: FixTools = fixToolTable((slug) => {
  const { defaults } = getTool(slug);
  return {
    name: `Tool ${slug}`,
    href: `/${slug}`,
    maxKb: defaults.engine === 'image-target-size' ? defaults.maxKb : null,
  };
});

async function englishText(): Promise<WorkspaceText> {
  return createWorkspaceText(await workspaceText('en'));
}

function settings(overrides: Partial<SizeCheckSettings>): SizeCheckSettings {
  return { ...SIZE_CHECK_DEFAULTS, ...overrides };
}

function requirementsOf(values: SizeCheckSettings): ImageRequirements {
  const plan = planSizeCheck(values);
  if (!plan.ok) throw new Error(`Settings with problems: ${JSON.stringify(plan.problems)}`);
  return plan.requirements;
}

/** The checks of a fixture against the settings, as the engine's `check` task makes them. */
function checksOf(name: string, values: SizeCheckSettings): readonly ImageCheck[] {
  const verdict = checkImageFile(fixture(name), requirementsOf(values));
  if (!verdict.ok) throw verdict.error;
  return verdict.value.checks;
}

describe('what the form asks for', () => {
  it('checks nothing until a field is filled in', () => {
    expect(planSizeCheck(SIZE_CHECK_DEFAULTS)).toEqual({
      ok: true,
      requirements: { formats: null, range: null, width: null, height: null, dpi: null },
    });
  });

  it('turns every field into a requirement, with KB counted the strict way', () => {
    expect(
      planSizeCheck(
        settings({
          maxKb: '50',
          minKb: '20',
          width: '200',
          height: '230',
          dpi: '300',
          format: 'jpeg-png',
        }),
      ),
    ).toEqual({
      ok: true,
      requirements: {
        formats: ['jpeg', 'png'],
        range: { minBytes: 20_480, maxBytes: 50_000 },
        width: 200,
        height: 230,
        dpi: 300,
      },
    });
    // A minimum alone has no upper bound, and a maximum alone no lower one.
    expect(requirementsOf(settings({ minKb: '20' })).range).toEqual({
      minBytes: 20_480,
      maxBytes: Number.POSITIVE_INFINITY,
    });
    expect(requirementsOf(settings({ maxKb: '20' })).range).toEqual({
      minBytes: 0,
      maxBytes: 20_000,
    });
    // 3.5 × 4.5 cm at 300 DPI is 413 × 531 px.
    expect(
      requirementsOf(settings({ width: '3.5', height: '4.5', unit: 'cm', dpi: '300' })),
    ).toMatchObject({ width: 413, height: 531, dpi: 300 });
  });

  it('says what to fix', () => {
    expect(planSizeCheck(settings({ maxKb: '20', minKb: '30' }))).toEqual({
      ok: false,
      problems: { minKb: { kind: 'minAboveMax', minBytes: 30_720, maxBytes: 20_000 } },
    });
    expect(planSizeCheck(settings({ width: '3.5', unit: 'cm' }))).toEqual({
      ok: false,
      problems: { dpi: { kind: 'dpiForUnit' } },
    });
    expect(planSizeCheck(settings({ width: '200.5', maxKb: 'x' }))).toMatchObject({
      ok: false,
      problems: { width: { kind: 'range', whole: true }, maxKb: { kind: 'range', whole: false } },
    });
  });
});

describe('the tool that fixes a file', () => {
  it('is none when the file passes', () => {
    const passing = settings({ maxKb: '300', width: '1200', height: '900', format: 'jpeg' });
    expect(fixFor(checksOf('photo.jpg', passing), passing, TOOLS)).toBeNull();
  });

  it('changes only the DPI when nothing else failed, which keeps every pixel', () => {
    const values = settings({ maxKb: '300', dpi: '200' });
    expect(fixFor(checksOf('density-300.jpg', values), values, TOOLS)).toEqual({
      tool: 'change-image-dpi',
      query: 'dpi=200',
    });
  });

  it('converts a file whose format is wrong when the form asks nothing of its size', () => {
    const png = settings({ format: 'png' });
    expect(fixFor(checksOf('photo.jpg', png), png, TOOLS)).toEqual({
      tool: 'image-converter',
      query: 'fmt=png&dpi=',
    });
    const jpegAt300 = settings({ format: 'jpeg', dpi: '300' });
    expect(fixFor(checksOf('transparent.png', jpegAt300), jpegAt300, TOOLS)).toEqual({
      tool: 'image-converter',
      query: 'fmt=jpeg&dpi=300',
    });
  });

  it('resizes the pixels with the photo resizer, keeping them exact', () => {
    const values = settings({ maxKb: '50', width: '200', height: '230' });
    expect(fixFor(checksOf('photo.jpg', values), values, TOOLS)).toEqual({
      tool: 'photo-resizer',
      query: 'max=50&min=&w=200&h=230&unit=px&dpi=&fmt=jpeg&exact=1&enlarge=1',
    });
  });

  it('makes a file smaller or larger in KB with the tool that does it', () => {
    const tooLarge = settings({ maxKb: '100' });
    expect(fixFor(checksOf('photo.jpg', tooLarge), tooLarge, TOOLS)).toEqual({
      tool: 'resize-image-to-kb',
      query: 'max=100&min=&w=&h=&unit=px&dpi=&fmt=jpeg',
    });
    const tooSmall = settings({ minKb: '20', maxKb: '50' });
    expect(fixFor(checksOf('tiny.jpg', tooSmall), tooSmall, TOOLS)).toMatchObject({
      tool: 'increase-image-size-kb',
      query: 'max=50&min=20&w=&h=&unit=px&dpi=&fmt=jpeg',
    });
  });

  it('keeps the tool’s own maximum when the form names only a minimum that fits under it', () => {
    const values = settings({ minKb: '20' });
    expect(fixFor(checksOf('tiny.jpg', values), values, TOOLS)?.query).toBe(
      'min=20&w=&h=&unit=px&dpi=&fmt=jpeg',
    );
    // 100 KB is 102,400 bytes, more than the tool's 50 KB: the maximum rises to 103 KB.
    const large = settings({ minKb: '100' });
    expect(fixFor(checksOf('tiny.jpg', large), large, TOOLS)?.query).toBe(
      'max=103&min=100&w=&h=&unit=px&dpi=&fmt=jpeg',
    );
  });

  it('raises a maximum just enough to hold a minimum', () => {
    expect(maxKbHolding('', 50)).toBeNull();
    expect(maxKbHolding('20', 50)).toBeNull();
    expect(maxKbHolding('48.8', 50)).toBeNull();
    expect(maxKbHolding('48.9', 50)).toBe(51);
    expect(maxKbHolding('19.5', null)).toBe(20);
    expect(maxKbHolding('100', 50)).toBe(103);
  });

  it('opens the fixing tool with valid settings that are at least as strict as the form (property)', () => {
    const whole = (min: number, max: number) =>
      fc.oneof(fc.constant(''), fc.integer({ min, max }).map(String));
    const formSettings = fc
      .record({
        maxKb: whole(1, 30_000),
        minKb: whole(1, 30_000),
        width: whole(1, 3000),
        height: whole(1, 3000),
        unit: fc.constantFrom(...LENGTH_UNITS),
        dpi: whole(IMAGE_OUTPUT_LIMITS.minDpi, 1200),
        format: fc.constantFrom(...CHECK_FORMATS),
      })
      .filter((values) => planSizeCheck(values).ok);
    const facts = fc.record({
      kind: fc.constantFrom(...IMAGE_KINDS),
      bytes: fc.integer({ min: 1, max: 40_000_000 }),
      width: fc.integer({ min: 1, max: 6000 }),
      height: fc.integer({ min: 1, max: 6000 }),
      density: fc.option(
        fc.record({ x: fc.integer({ min: 1, max: 1200 }), y: fc.integer({ min: 1, max: 1200 }) }),
      ),
    });
    fc.assert(
      fc.property(formSettings, facts, (values, file) => {
        const requirements = requirementsOf(values);
        const checks = modelChecks(requirements, file);
        const fix = fixFor(checks, values, TOOLS);
        if (checks.every((check) => check.ok)) {
          expect(fix).toBeNull();
          return;
        }
        if (fix === null) throw new Error('A failed check has no fix');
        expectStrictFix(fix.tool, new URLSearchParams(fix.query), requirements);
      }),
      { numRuns: 500 },
    );
  });
});

/** The engine's checks of a file with these facts (as `checkImage` makes them). */
function modelChecks(
  requirements: ImageRequirements,
  file: {
    readonly kind: (typeof IMAGE_KINDS)[number];
    readonly bytes: number;
    readonly width: number;
    readonly height: number;
    readonly density: Density | null;
  },
): ImageCheck[] {
  const { formats, range, width, height, dpi } = requirements;
  const checks: ImageCheck[] = [];
  if (formats !== null) {
    checks.push({
      kind: 'format',
      ok: formats.includes(file.kind),
      expected: formats,
      actual: file.kind,
    });
  }
  if (range !== null) {
    checks.push({
      kind: 'bytes',
      ok: isWithinRange(file.bytes, range),
      expected: range,
      actual: file.bytes,
    });
  }
  if (width !== null) {
    checks.push({ kind: 'width', ok: file.width === width, expected: width, actual: file.width });
  }
  if (height !== null) {
    checks.push({
      kind: 'height',
      ok: file.height === height,
      expected: height,
      actual: file.height,
    });
  }
  if (dpi !== null) {
    checks.push({
      kind: 'dpi',
      ok: file.density?.x === dpi && file.density.y === dpi,
      expected: dpi,
      actual: file.density,
    });
  }
  return checks;
}

/** The fixing tool reads `query` into settings without a problem, as strict as `form`. */
function expectStrictFix(tool: FixTool, query: URLSearchParams, form: ImageRequirements): void {
  const { defaults } = getTool(tool);
  const unusable = (problems: object) =>
    new Error(`${tool} ${query.toString()}: ${JSON.stringify(problems)}`);
  if (defaults.engine === 'image-target-size') {
    const read = readFieldQuery(IMAGE_TARGET_FIELDS, query, imageTargetDefaults(defaults, null));
    const plan = planImageTarget(read, defaults.goal);
    if (!plan.ok) throw unusable(plan.problems);
    const { job, range } = plan;
    if (form.range !== null) {
      expect(range.minBytes).toBeGreaterThanOrEqual(form.range.minBytes);
      expect(range.maxBytes).toBeLessThanOrEqual(form.range.maxBytes);
    }
    if (form.width !== null) expect(job.width).toBe(form.width);
    if (form.height !== null) expect(job.height).toBe(form.height);
    if (form.width !== null || form.height !== null) {
      expect(job.lockDimensions).toBe(true);
      expect(job.allowUpscale).toBe(true);
    }
    if (form.dpi !== null) expect(job.dpi).toBe(form.dpi);
    if (form.formats !== null) expect(form.formats).toContain(job.format);
    return;
  }
  if (defaults.engine === 'image-convert') {
    const plan = planConvert(readFieldQuery(CONVERT_FIELDS, query, convertDefaults(defaults)));
    if (!plan.ok) throw unusable(plan.problems);
    expect(form.range ?? form.width ?? form.height).toBeNull();
    if (form.dpi !== null) expect(plan.job.dpi).toBe(form.dpi);
    if (form.formats !== null) expect(form.formats).toContain(plan.job.format);
    return;
  }
  if (defaults.engine === 'image-dpi') {
    const plan = planDpi(readFieldQuery(DPI_FIELDS, query, dpiDefaults(defaults)), 0.9);
    if (!plan.ok) throw unusable(plan.problems);
    expect(plan.dpi).toBe(form.dpi);
    return;
  }
  throw new Error(`${tool} is no fixing tool`);
}

describe('the report', () => {
  it('lists the facts of the file, the verdict and a link to the fix', async () => {
    const text = await englishText();
    const values = settings({ maxKb: '100', format: 'jpeg' });
    const verdict = checkImageFile(fixture('photo.jpg'), requirementsOf(values));
    if (!verdict.ok) throw verdict.error;
    const view = sizeCheckView(TOOLS)({ verdict: verdict.value, settings: values }, text);
    expect(view).toEqual({
      files: [],
      preview: null,
      // English pages write numbers the Indian way (en-IN): 2,70,414.
      facts: ['264.1 KB', '2,70,414 bytes', '1,200 × 900 px', '25 DPI', 'JPG'],
      verdict: [
        { ok: true, requirement: { kind: 'format', formats: ['jpeg'] } },
        { ok: false, requirement: { kind: 'bytes', minKb: null, maxKb: 100 } },
      ],
      notices: [],
      fix: {
        label: 'Fix it with Tool resize-image-to-kb',
        href: '/resize-image-to-kb?max=100&min=&w=&h=&unit=px&dpi=&fmt=jpeg',
      },
    });
  });

  it('says when nothing was checked, a file states no DPI and a photo is stored turned', async () => {
    const text = await englishText();
    const view = sizeCheckView(TOOLS);
    const plain = checkImageFile(fixture('tiny.jpg'), requirementsOf(SIZE_CHECK_DEFAULTS));
    if (!plain.ok) throw plain.error;
    expect(view({ verdict: plain.value, settings: SIZE_CHECK_DEFAULTS }, text)).toMatchObject({
      facts: ['0.3 KB', '268 bytes', '1 × 1 px', 'No DPI', 'JPG'],
      verdict: [],
      notices: [
        'To check this file against a form, enter what the form asks for under “What the form asks for”.',
      ],
    });
    expect(view({ verdict: plain.value, settings: SIZE_CHECK_DEFAULTS }, text).fix).toBeUndefined();

    const sideways = checkImageFile(fixture('orientation-6.jpg'), requirementsOf(settings({})));
    const upsideDown = checkImageFile(fixture('orientation-3.jpg'), requirementsOf(settings({})));
    if (!sideways.ok || !upsideDown.ok) throw new Error('The orientation fixtures are no images');
    expect(
      view({ verdict: sideways.value, settings: SIZE_CHECK_DEFAULTS }, text).notices,
    ).toContain(
      'This photo is stored sideways, as 40 × 60 px, with a note in the file that turns it upright. Portals that ignore the note may see it sideways and read those sizes. The image tools on this site save photos upright.',
    );
    expect(
      view({ verdict: upsideDown.value, settings: SIZE_CHECK_DEFAULTS }, text).notices,
    ).toContain(
      'This photo is stored turned or mirrored, with a note in the file that shows it the right way. Portals that ignore the note may show it that way. The image tools on this site save photos upright.',
    );
  });

  it('names the DPI of each direction when they differ', async () => {
    const text = await englishText();
    const verdict = checkImageFile(fixture('density-300.jpg'), requirementsOf(SIZE_CHECK_DEFAULTS));
    if (!verdict.ok) throw verdict.error;
    const stretched = {
      ...verdict.value,
      info: { ...verdict.value.info, density: { x: 300, y: 600 } },
    };
    expect(
      sizeCheckView(TOOLS)({ verdict: stretched, settings: SIZE_CHECK_DEFAULTS }, text).facts,
    ).toContain('300 × 600 DPI');
  });

  it('warns when a size passes only one way of counting KB', async () => {
    const text = await englishText();
    const view = sizeCheckView(TOOLS);
    // The signature fixture has 38,250 bytes.
    const noticesFor = (overrides: Partial<SizeCheckSettings>) => {
      const values = settings(overrides);
      const verdict = checkImageFile(fixture('signature.jpg'), requirementsOf(values));
      if (!verdict.ok) throw verdict.error;
      return view({ verdict: verdict.value, settings: values }, text).notices;
    };
    // 38 KB is 38,000 bytes counted by 1000 and 38,912 by 1024: only the second fits.
    expect(noticesFor({ maxKb: '38' })).toEqual([
      'This file is 38,250 bytes: within 38 KB where 1 KB is 1024 bytes, but over it where 1 KB is 1000 bytes. Make it at most 38,000 bytes to be safe on every portal.',
    ]);
    expect(noticesFor({ maxKb: '37' })).toEqual([]);
    expect(noticesFor({ minKb: '38' })).toEqual([
      'This file is 38,250 bytes: at least 38 KB where 1 KB is 1000 bytes, but under it where 1 KB is 1024 bytes. Make it at least 38,912 bytes to be safe on every portal.',
    ]);
    expect(noticesFor({ minKb: '39' })).toEqual([]);
    expect(noticesFor({ minKb: '30', maxKb: '40' })).toEqual([]);
  });

  it('tells screen readers that files were checked', async () => {
    const text = await englishText();
    const values = settings({ maxKb: '100' });
    const verdict = checkImageFile(fixture('photo.jpg'), requirementsOf(values));
    if (!verdict.ok) throw verdict.error;
    const output = { verdict: verdict.value, settings: values };
    const item = {
      id: 'file-1',
      file: new File([new Uint8Array(4)], 'photo.jpg', { type: 'image/jpeg' }),
      status: 'done' as const,
      progress: null,
      output,
      error: null,
      key: 'key',
    };
    const view = sizeCheckView(TOOLS);
    expect(statusText(text, [item], view, true, 'report')).toBe(
      "photo.jpg was checked. Doesn't meet ≤ 100 KB",
    );
    expect(statusText(text, [item, { ...item, id: 'file-2' }], view, true, 'report')).toBe(
      '2 files were checked.',
    );
  });
});
