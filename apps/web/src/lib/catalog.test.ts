import { describe, expect, it, vi } from 'vitest';
import { HUBS } from '@formtools/shared/routes';
import { ALL_TOOLS, SIZE_PRESET_PAGES, TOOL_CATEGORIES } from '@formtools/shared/tools';
import {
  CATEGORY_HUBS,
  hubLinks,
  popularPresetPages,
  presetLinks,
  rankTools,
  searchEntriesFor,
  toolLinks,
  visibleHubs,
} from './catalog';

vi.mock('next-intl/server', () => import('@/test/intl'));

const NO_PASSPORT = { hasPublishedPassportPresets: false };
const WITH_PASSPORT = { hasPublishedPassportPresets: true };

function presetPage(slug: string) {
  const page = SIZE_PRESET_PAGES.find((candidate) => candidate.slug === slug);
  if (page === undefined) throw new Error(`no preset page ${slug}`);
  return page;
}

describe('visibility', () => {
  it('lists the passport hub and tool only once a passport preset is published', () => {
    expect(visibleHubs(NO_PASSPORT)).not.toContain('passport-visa-photo');
    expect(visibleHubs(WITH_PASSPORT)).toEqual([...HUBS]);
    expect(rankTools(NO_PASSPORT).map((tool) => tool.slug)).not.toContain('passport-photo-maker');
    expect(rankTools(WITH_PASSPORT)).toHaveLength(ALL_TOOLS.length);
  });

  it('keeps category hubs inside the hub list', () => {
    for (const hub of CATEGORY_HUBS) expect(HUBS).toContain(hub);
  });
});

describe('rankTools', () => {
  it('orders by popularity, then by category', () => {
    const ranked = rankTools(WITH_PASSPORT);
    for (let index = 1; index < ranked.length; index += 1) {
      const previous = ranked[index - 1];
      const current = ranked[index];
      if (previous === undefined || current === undefined) throw new Error('unreachable');
      expect(previous.popularity).toBeLessThanOrEqual(current.popularity);
      if (previous.popularity === current.popularity) {
        expect(TOOL_CATEGORIES.indexOf(previous.category)).toBeLessThanOrEqual(
          TOOL_CATEGORIES.indexOf(current.category),
        );
      }
    }
  });
});

describe('popularPresetPages', () => {
  it('filters by kind and orders by popularity, then by the order of kinds', () => {
    const pages = popularPresetPages(['pdf-kb', 'image-kb']);
    expect(pages.every((page) => page.kind !== 'image-pixels')).toBe(true);
    expect(pages[0]?.popularity).toBe(1);
    expect(pages[0]?.kind).toBe('pdf-kb');
    expect(pages[1]?.kind).toBe('image-kb');
    expect(popularPresetPages([])).toEqual([]);
  });
});

describe('localized links', () => {
  it('names tools from the catalog and prefixes Hindi paths', async () => {
    const [english] = await toolLinks('en', rankTools(NO_PASSPORT).slice(0, 1));
    expect(english).toEqual({
      slug: 'resize-image-to-kb',
      name: 'Resize Image to KB',
      summary: expect.any(String) as string,
      href: '/resize-image-to-kb',
      icon: 'scale',
    });
    const [hindi] = await toolLinks('hi', rankTools(NO_PASSPORT).slice(0, 1));
    expect(hindi?.href).toBe('/hi/resize-image-to-kb');
    expect(hindi?.name).not.toBe(english?.name);
  });

  it('groups every visible tool under its hubs', async () => {
    const hubs = await hubLinks('en', NO_PASSPORT);
    expect(hubs.map((hub) => hub.hub)).toEqual(visibleHubs(NO_PASSPORT));
    const pdf = hubs.find((hub) => hub.hub === 'pdf-tools');
    expect(pdf).toMatchObject({ name: 'PDF tools', href: '/pdf-tools' });
    expect(pdf?.tools.map((tool) => tool.slug)).toContain('compress-pdf');
    const listed = new Set(hubs.flatMap((hub) => hub.tools.map((tool) => tool.slug)));
    expect(listed.size).toBe(rankTools(NO_PASSPORT).length);
  });

  it('labels size presets in KB, MB and pixels', async () => {
    const links = await presetLinks('en', [
      presetPage('resize-image-to-20kb'),
      presetPage('compress-pdf-to-1mb'),
      presetPage('resize-image-to-200x230-pixels'),
    ]);
    expect(links.map((link) => link.title)).toEqual([
      'Resize image to 20 KB',
      'Compress PDF to 1 MB',
      'Resize image to 200 × 230 pixels',
    ]);
    expect(links[1]?.href).toBe('/compress-pdf-to-1mb');
    const [hindi] = await presetLinks('hi', [presetPage('resize-image-to-20kb')]);
    expect(hindi?.href).toBe('/hi/resize-image-to-20kb');
    expect(hindi?.title).toContain('20 KB');
  });
});

describe('searchEntriesFor', () => {
  it('indexes every visible tool and preset page with localized text', async () => {
    const entries = await searchEntriesFor('hi', NO_PASSPORT);
    expect(entries).toHaveLength(rankTools(NO_PASSPORT).length + SIZE_PRESET_PAGES.length);
    expect(entries.every((entry) => entry.href.startsWith('/hi/'))).toBe(true);
    const preset = entries.find((entry) => entry.id === 'compress-pdf-to-200kb');
    expect(preset).toMatchObject({ kind: 'preset', icon: 'file-down' });
    expect(preset?.terms).toContain('compress pdf to 200kb');
    const tool = entries.find((entry) => entry.id === 'resize-image-to-kb');
    expect(tool?.terms).toContain('photo ka size kam karna');
    expect(entries.some((entry) => entry.id === 'passport-photo-maker')).toBe(false);
  });
});
