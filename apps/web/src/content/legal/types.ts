/**
 * Legal and trust pages (AGENTS.md §5) as typed content: every locale has one content module
 * that turns the facts from Settings into documents. Conditions (advertising, the analytics mode,
 * a grievance officer…) are plain code, so no template language is needed, and `legal.test.ts`
 * checks that every locale produces the same structure for every combination of facts.
 */
import type { PolicyLink } from '@formtools/shared/constants';
import type { LegalPage } from '@formtools/shared/routes';

/** Pages rendered from these documents (`/contact` is a form page with its own copy). */
export const LEGAL_DOCUMENT_IDS = [
  'about',
  'privacy',
  'terms',
  'disclaimer',
  'cookies',
] as const satisfies readonly LegalPage[];
export type LegalDocumentId = (typeof LEGAL_DOCUMENT_IDS)[number];

/** Everything the templates may say about the site, derived from Settings (see facts.ts). */
export interface LegalFacts {
  readonly siteName: string;
  /** Who runs the site (Settings › Legal), or null until the owner fills it in. */
  readonly operator: string | null;
  /** "City, Country", the country alone, or null. */
  readonly location: string | null;
  readonly country: string | null;
  readonly city: string | null;
  readonly contactEmail: string | null;
  readonly grievanceOfficer: { readonly name: string; readonly email: string | null } | null;
  /** An AdSense publisher ID is set: the site is applying for or showing Google ads. */
  readonly advertising: boolean;
  /** Analytics stores a random returning-visitor ID (Settings › Analytics mode). */
  readonly anonymousId: boolean;
  readonly analyticsRetentionDays: number;
  readonly contactRetentionMonths: number;
  /** The contact form runs Cloudflare Turnstile. */
  readonly turnstile: boolean;
  readonly contactForm: boolean;
}

/** A run of text inside a paragraph or list item. */
export type Inline =
  | string
  | { readonly kind: 'page'; readonly page: LegalPage; readonly text: string }
  | { readonly kind: 'external'; readonly policy: PolicyLink; readonly text: string }
  | { readonly kind: 'email'; readonly address: string }
  | { readonly kind: 'code'; readonly text: string };

export type Block =
  | { readonly kind: 'paragraph'; readonly content: readonly Inline[] }
  | { readonly kind: 'list'; readonly items: readonly (readonly Inline[])[] };

export interface LegalSection {
  /** Anchor id, unique within the document and the same in every locale. */
  readonly id: string;
  readonly title: string;
  readonly blocks: readonly Block[];
}

export interface LegalDocument {
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly title: string;
  readonly lead: string;
  /** Show the owner's effective date (policies only; the about page has none). */
  readonly dated: boolean;
  readonly sections: readonly LegalSection[];
}

export type LegalContent = Readonly<Record<LegalDocumentId, (facts: LegalFacts) => LegalDocument>>;

/* Builders keep the content modules readable. */

export function page(target: LegalPage, text: string): Inline {
  return { kind: 'page', page: target, text };
}

export function external(policy: PolicyLink, text: string): Inline {
  return { kind: 'external', policy, text };
}

export function email(address: string): Inline {
  return { kind: 'email', address };
}

export function code(text: string): Inline {
  return { kind: 'code', text };
}

export function paragraph(...content: Inline[]): Block {
  return { kind: 'paragraph', content };
}

/** A bulleted list; each item is a string or an array of inline runs. */
export function list(...items: (string | readonly Inline[])[]): Block {
  return { kind: 'list', items: items.map((item) => (typeof item === 'string' ? [item] : item)) };
}

export function section(id: string, title: string, ...blocks: Block[]): LegalSection {
  return { id, title, blocks };
}

/** Sections in order, leaving out the ones whose condition is false. */
export function sections(...items: (LegalSection | false)[]): LegalSection[] {
  return items.filter((item): item is LegalSection => item !== false);
}
