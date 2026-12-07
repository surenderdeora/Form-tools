/**
 * Ad slot registry and placement rules (AGENTS.md §9). The rules here are enforced in code
 * (AdSlot component, page templates) and verified by Playwright geometry tests.
 */
import { z } from 'zod';

export const PAGE_TYPES = [
  'home',
  'hub',
  'tool',
  'preset',
  'exam',
  'guide',
  'guides-index',
  'legal',
  'contact',
  'search',
  'offline',
  'error',
  'not-found',
  'maintenance',
  'admin',
  'setup',
  'auth',
] as const;
export type PageType = (typeof PAGE_TYPES)[number];

/**
 * Every page marks its root element with its type, e.g. `data-page-type="not-found"`. The
 * analytics tracker reads it (404 reporting) and the ad geometry tests use it to check pages.
 */
export const PAGE_TYPE_ATTRIBUTE = 'data-page-type';

export function pageTypeAttribute(type: PageType): { readonly [PAGE_TYPE_ATTRIBUTE]: PageType } {
  return { [PAGE_TYPE_ATTRIBUTE]: type };
}

/** Page types that may show ads at all (further gated by enough content + settings). */
export const AD_ELIGIBLE_PAGE_TYPES: ReadonlySet<PageType> = new Set<PageType>([
  'tool',
  'preset',
  'exam',
  'guide',
]);

export const AD_SLOT_IDS = ['content_1', 'content_2', 'content_3', 'rail_sticky'] as const;
export type AdSlotId = (typeof AD_SLOT_IDS)[number];

export interface AdSlotDefinition {
  readonly id: AdSlotId;
  /** Where the slot sits in the page template. */
  readonly placement: 'after-how-to' | 'before-faq' | 'between-guide-paragraphs' | 'desktop-rail';
  readonly pageTypes: readonly PageType[];
  /** Reserved height (px) so filling the slot never shifts layout. */
  readonly reservedHeight: { readonly mobile: number; readonly desktop: number };
  /** Only rendered when the viewport is at least this wide (px). */
  readonly minViewportWidth: number;
  /** Requires the page to report enough unique content (see AD_RULES.minContentWords). */
  readonly requiresSubstantialContent: boolean;
  readonly counts: 'display-unit';
}

export const AD_SLOTS: Readonly<Record<AdSlotId, AdSlotDefinition>> = {
  content_1: {
    id: 'content_1',
    placement: 'after-how-to',
    pageTypes: ['tool', 'preset', 'exam'],
    reservedHeight: { mobile: 280, desktop: 280 },
    minViewportWidth: 0,
    requiresSubstantialContent: false,
    counts: 'display-unit',
  },
  content_2: {
    id: 'content_2',
    placement: 'before-faq',
    pageTypes: ['tool', 'preset', 'exam'],
    reservedHeight: { mobile: 280, desktop: 280 },
    minViewportWidth: 0,
    requiresSubstantialContent: true,
    counts: 'display-unit',
  },
  content_3: {
    id: 'content_3',
    placement: 'between-guide-paragraphs',
    pageTypes: ['guide'],
    reservedHeight: { mobile: 280, desktop: 280 },
    minViewportWidth: 0,
    requiresSubstantialContent: true,
    counts: 'display-unit',
  },
  rail_sticky: {
    id: 'rail_sticky',
    placement: 'desktop-rail',
    pageTypes: ['tool', 'preset', 'exam', 'guide'],
    reservedHeight: { mobile: 0, desktop: 600 },
    minViewportWidth: 1280,
    requiresSubstantialContent: false,
    counts: 'display-unit',
  },
};

/** Hard placement rules (AGENTS.md §9), shared by components and tests. */
export const AD_RULES = {
  /** Minimum vertical gap between an ad and any tool control (upload, process, download…). */
  minDistanceFromToolControlsPx: 150,
  /** Minimum gap between an ad and other interactive elements (plus a heading/paragraph). */
  minDistanceFromInteractivePx: 48,
  maxMobileDisplayUnits: 3,
  /** Ad height ÷ main content height on mobile (stricter than the Better Ads 30% limit). */
  maxMobileDensity: 0.25,
  mobileMaxWidthPx: 767,
  /** A page needs at least this many words of unique main content to show content_2/content_3. */
  minContentWords: 400,
  /** Slots start loading this far before entering the viewport. */
  lazyLoadRootMarginPx: 200,
} as const;

export const AD_LABEL_KEY = 'ads.label';

/** Data attributes used by the AdSlot component and by geometry tests. */
export const AD_DATA_ATTRIBUTES = {
  slot: 'data-ad-slot-id',
  toolControl: 'data-tool-control',
  toolWorkspace: 'data-tool-workspace',
  noAdsZone: 'data-no-ads',
} as const;

export const adsSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  publisherId: z
    .string()
    .regex(/^ca-pub-\d{10,20}$/, { error: 'must look like ca-pub-1234567890123456' })
    .nullable()
    .default(null),
  slots: z
    .object({
      content_1: z.object({
        enabled: z.boolean(),
        adUnitId: z
          .string()
          .regex(/^\d{6,20}$/)
          .nullable(),
      }),
      content_2: z.object({
        enabled: z.boolean(),
        adUnitId: z
          .string()
          .regex(/^\d{6,20}$/)
          .nullable(),
      }),
      content_3: z.object({
        enabled: z.boolean(),
        adUnitId: z
          .string()
          .regex(/^\d{6,20}$/)
          .nullable(),
      }),
      rail_sticky: z.object({
        enabled: z.boolean(),
        adUnitId: z
          .string()
          .regex(/^\d{6,20}$/)
          .nullable(),
      }),
    })
    .default({
      content_1: { enabled: false, adUnitId: null },
      content_2: { enabled: false, adUnitId: null },
      content_3: { enabled: false, adUnitId: null },
      rail_sticky: { enabled: false, adUnitId: null },
    }),
  autoAds: z.boolean().default(false),
  anchorAds: z.boolean().default(false),
  vignetteAds: z.boolean().default(false),
});
export type AdsSettings = z.infer<typeof adsSettingsSchema>;

export interface AdEligibilityInput {
  readonly pageType: PageType;
  readonly settings: AdsSettings;
  /** Words of unique main content on the page (computed at render time). */
  readonly contentWords: number;
}

/** Whether the AdSense script may load on this page at all (AGENTS.md §9). */
export function isAdScriptAllowed(input: AdEligibilityInput): boolean {
  return (
    input.settings.enabled &&
    input.settings.publisherId !== null &&
    AD_ELIGIBLE_PAGE_TYPES.has(input.pageType) &&
    enabledSlotsFor(input).length > 0
  );
}

/** Slots that may render on this page, in document order. */
export function enabledSlotsFor(input: AdEligibilityInput): AdSlotId[] {
  if (!input.settings.enabled || input.settings.publisherId === null) return [];
  if (!AD_ELIGIBLE_PAGE_TYPES.has(input.pageType)) return [];
  return AD_SLOT_IDS.filter((id) => {
    const slot = AD_SLOTS[id];
    const config = input.settings.slots[id];
    if (!config.enabled || config.adUnitId === null) return false;
    if (!slot.pageTypes.includes(input.pageType)) return false;
    if (slot.requiresSubstantialContent && input.contentWords < AD_RULES.minContentWords)
      return false;
    return true;
  });
}

/** ads.txt line for the publisher (`google.com, pub-…, DIRECT, f08c47fec0942fa0`). */
export function adsTxtLineFor(publisherId: string): string {
  return `google.com, ${publisherId.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`;
}

const ADS_TXT_LINE =
  /^([a-z0-9.-]+\.[a-z]{2,}),\s*([A-Za-z0-9-_.]+),\s*(DIRECT|RESELLER)(?:,\s*([a-z0-9]+))?$/;

export interface AdsTxtProblem {
  readonly line: number;
  readonly message: string;
}

/** Validates ads.txt content (IAB ads.txt 1.1 record lines, variables and comments). */
export function validateAdsTxt(content: string): AdsTxtProblem[] {
  const problems: AdsTxtProblem[] = [];
  content.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (line === '') return;
    if (/^(contact|subdomain|inventorypartnerdomain|ownerdomain|managerdomain)=/i.test(line))
      return;
    if (!ADS_TXT_LINE.test(line)) {
      problems.push({
        line: index + 1,
        message: 'expected: domain, account id, DIRECT or RESELLER[, certification id]',
      });
    }
  });
  return problems;
}
