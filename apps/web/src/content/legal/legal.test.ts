import { describe, expect, it } from 'vitest';
import { CONTACT_RETENTION_MONTHS, POLICY_LINKS } from '@formtools/shared/constants';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@formtools/shared/i18n';
import {
  brandingSettingsSchema,
  defaultPublicSettings,
  type PublicSettings,
} from '@formtools/shared/schemas/settings';
import { checkMetaLengths } from '@formtools/shared/seo';
import { composeTitle } from '@/lib/metadata';
import {
  LEGAL_DOCUMENT_IDS,
  legalDocument,
  legalFactsFrom,
  type Block,
  type Inline,
  type LegalDocument,
} from './index';

/** Longest site name Settings accepts: the title must still fit with it. */
const LONGEST_SITE_NAME = 'x'.repeat(brandingSettingsSchema.shape.siteName.unwrap().maxLength ?? 0);

interface Variant {
  readonly operator: string;
  readonly country: string;
  readonly city: string;
  readonly contactEmail: string | null;
  readonly officer: readonly [name: string, email: string | null];
  readonly publisherId: string | null;
  readonly anonymousId: boolean;
  readonly turnstile: boolean;
  readonly contactForm: boolean;
}

/** Every combination of the settings the templates depend on (768 variants). */
function variants(): Variant[] {
  const result: Variant[] = [];
  for (const operator of ['', 'Example Media'])
    for (const country of ['', 'India'])
      for (const city of ['', 'Pune'])
        for (const contactEmail of [null, 'hello@example.org'])
          for (const officer of [
            ['', null],
            ['Example Officer', null],
            ['Example Officer', 'grievance@example.org'],
          ] as const)
            for (const publisherId of [null, 'ca-pub-1234567890123456'])
              for (const anonymousId of [false, true])
                for (const turnstile of [false, true])
                  for (const contactForm of [true, false])
                    result.push({
                      operator,
                      country,
                      city,
                      contactEmail,
                      officer,
                      publisherId,
                      anonymousId,
                      turnstile,
                      contactForm,
                    });
  return result;
}

function settingsFor(variant: Variant): PublicSettings {
  const base = defaultPublicSettings();
  return {
    ...base,
    branding: { ...base.branding, siteName: 'Example Tools', contactEmail: variant.contactEmail },
    legal: {
      ...base.legal,
      operatorName: variant.operator,
      country: variant.country,
      city: variant.city,
      grievanceOfficerName: variant.officer[0],
      grievanceOfficerEmail: variant.officer[1],
      effectiveDate: '2026-12-07',
    },
    ads: { ...base.ads, publisherId: variant.publisherId },
    analyticsMode: variant.anonymousId ? 'anonymous-id' : 'cookieless',
    turnstileSiteKey: variant.turnstile ? '1x00000000000000000000AA' : null,
    features: { contactForm: variant.contactForm },
  };
}

/** Links, addresses and code in a run of text, in order; locales may word the rest freely. */
function anchorsOf(content: readonly Inline[]): string[] {
  return content.flatMap((inline) => {
    if (typeof inline === 'string') return [];
    switch (inline.kind) {
      case 'page':
        return [`page:${inline.page}`];
      case 'external':
        return [`external:${inline.policy}`];
      case 'email':
        return [`email:${inline.address}`];
      case 'code':
        return [`code:${inline.text}`];
    }
  });
}

function shapeOf(block: Block): unknown {
  return block.kind === 'paragraph'
    ? { kind: 'paragraph', anchors: anchorsOf(block.content) }
    : { kind: 'list', items: block.items.map(anchorsOf) };
}

/** What every locale must agree on: sections, blocks, list items and every link. */
function structureOf(document: LegalDocument): unknown {
  return {
    dated: document.dated,
    sections: document.sections.map((section) => ({
      id: section.id,
      blocks: section.blocks.map(shapeOf),
    })),
  };
}

function textsOf(document: LegalDocument): string[] {
  const inlineText = (inline: Inline) =>
    typeof inline === 'string' ? inline : inline.kind === 'email' ? inline.address : inline.text;
  const blockTexts = (block: Block) =>
    block.kind === 'paragraph'
      ? [block.content.map(inlineText).join('')]
      : block.items.map((item) => item.map(inlineText).join(''));
  return [
    document.metaTitle,
    document.metaDescription,
    document.title,
    document.lead,
    ...document.sections.flatMap((section) => [
      section.title,
      ...section.blocks.flatMap(blockTexts),
    ]),
  ];
}

const VARIANTS = variants();

/** Nothing filled in or switched on beyond the defaults. */
const PLAIN: Variant = {
  operator: '',
  country: '',
  city: '',
  contactEmail: null,
  officer: ['', null],
  publisherId: null,
  anonymousId: false,
  turnstile: false,
  contactForm: true,
};

/** Everything filled in and switched on. */
const FULL: Variant = {
  operator: 'Example Media',
  country: 'India',
  city: 'Pune',
  contactEmail: 'hello@example.org',
  officer: ['Example Officer', 'grievance@example.org'],
  publisherId: 'ca-pub-1234567890123456',
  anonymousId: true,
  turnstile: true,
  contactForm: true,
};

describe('legal facts', () => {
  it('fills the templates from Settings and leaves blanks out', () => {
    const defaults = legalFactsFrom(defaultPublicSettings());
    expect(defaults).toMatchObject({
      operator: null,
      location: 'India',
      contactEmail: null,
      grievanceOfficer: null,
      advertising: false,
      anonymousId: false,
      turnstile: false,
      contactForm: true,
      contactRetentionMonths: CONTACT_RETENTION_MONTHS,
    });
    const full = legalFactsFrom(
      settingsFor({ ...FULL, operator: '  Example Media ', contactForm: false }),
    );
    expect(full).toMatchObject({
      operator: 'Example Media',
      location: 'Pune, India',
      grievanceOfficer: { name: 'Example Officer', email: 'grievance@example.org' },
      advertising: true,
      anonymousId: true,
      turnstile: true,
      contactForm: false,
    });
    const cityOnly = legalFactsFrom(settingsFor({ ...PLAIN, city: 'Pune' }));
    expect(cityOnly.location).toBe('Pune');
  });
});

describe('legal documents', () => {
  // Both checks walk all 768 variants; they collect mismatches and assert once (fast under coverage).
  it('have the same structure and links in every locale, for every combination of settings', () => {
    const others = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
    const mismatches: string[] = [];
    for (const [index, variant] of VARIANTS.entries()) {
      const facts = legalFactsFrom(settingsFor(variant));
      for (const id of LEGAL_DOCUMENT_IDS) {
        const reference = JSON.stringify(structureOf(legalDocument(DEFAULT_LOCALE, id, facts)));
        for (const locale of others) {
          const structure = JSON.stringify(structureOf(legalDocument(locale, id, facts)));
          if (structure !== reference) mismatches.push(`variant ${String(index)}: ${locale} ${id}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('never print placeholders, empty runs or stray spacing', () => {
    const placeholder = /undefined|null|NaN|\[object|\$\{|\{\w+\}/;
    const spacing = / {2}| [.,;:।)]|\( /;
    const problems = new Set<string>();
    for (const variant of VARIANTS) {
      const facts = legalFactsFrom(settingsFor(variant));
      for (const locale of LOCALES) {
        for (const id of LEGAL_DOCUMENT_IDS) {
          for (const text of textsOf(legalDocument(locale, id, facts))) {
            if (
              text === '' ||
              text !== text.trim() ||
              placeholder.test(text) ||
              spacing.test(text)
            ) {
              problems.add(`${locale} ${id}: ${text}`);
            }
          }
        }
      }
    }
    expect([...problems]).toEqual([]);
  });

  it('use unique section anchors and only known policy links', () => {
    const facts = legalFactsFrom(settingsFor(FULL));
    for (const locale of LOCALES) {
      for (const id of LEGAL_DOCUMENT_IDS) {
        const document = legalDocument(locale, id, facts);
        const anchors = document.sections.map((section) => section.id);
        expect(new Set(anchors).size).toBe(anchors.length);
        for (const anchor of anchors) expect(anchor).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      }
    }
    for (const url of Object.values(POLICY_LINKS)) expect(url).toMatch(/^https:\/\//);
  });

  it('describe advertising, the analytics ID and Turnstile only when they are in use', () => {
    const sectionIds = (locale: Locale, variant: Variant, id: 'privacy' | 'cookies') =>
      legalDocument(locale, id, legalFactsFrom(settingsFor(variant))).sections.map(
        (section) => section.id,
      );
    const plain = PLAIN;
    const advertising = { ...plain, publisherId: FULL.publisherId };
    for (const locale of LOCALES) {
      expect(sectionIds(locale, plain, 'privacy')).not.toContain('advertising');
      expect(sectionIds(locale, advertising, 'privacy')).toContain('advertising');
      expect(sectionIds(locale, plain, 'cookies')).not.toContain('advertising-cookies');
      expect(sectionIds(locale, advertising, 'cookies')).toContain('advertising-cookies');
    }
    const privacyText = (variant: Variant) =>
      textsOf(legalDocument('en', 'privacy', legalFactsFrom(settingsFor(variant)))).join('\n');
    expect(privacyText(plain)).not.toContain('Turnstile');
    expect(privacyText({ ...plain, turnstile: true })).toContain('Turnstile');
    expect(privacyText({ ...plain, turnstile: true, contactForm: false })).not.toContain(
      'Turnstile',
    );
    expect(privacyText(plain)).not.toContain('random identifier');
    expect(privacyText({ ...plain, anonymousId: true })).toContain('random identifier');
  });

  it('keep titles and descriptions within the search limits', () => {
    const facts = legalFactsFrom(settingsFor(PLAIN));
    expect(LONGEST_SITE_NAME.length).toBeGreaterThan(0);
    for (const siteName of ['Site Name', LONGEST_SITE_NAME]) {
      for (const locale of LOCALES) {
        const titles = new Set<string>();
        for (const id of LEGAL_DOCUMENT_IDS) {
          const document = legalDocument(locale, id, { ...facts, siteName });
          const title = composeTitle(document.metaTitle, siteName);
          expect(checkMetaLengths(title, document.metaDescription), `${locale} ${id}`).toEqual([]);
          titles.add(document.metaTitle);
        }
        expect(titles.size).toBe(LEGAL_DOCUMENT_IDS.length);
      }
    }
  });
});
