/** Feature flags with safe defaults; the owner can override them in admin Settings. */
import { z } from 'zod';

export const FEATURE_FLAGS = {
  commandPalette: { default: true, description: 'Ctrl/Cmd+K search across tools and presets' },
  batchQueue: { default: true, description: 'Queue several files and download them as a ZIP' },
  languageSuggestion: {
    default: true,
    description: 'Show a dismissible banner suggesting the visitor’s language (never redirects)',
  },
  pwa: { default: true, description: 'Installable app with offline page and cached tool engines' },
  pdfRasterMode: {
    default: true,
    description: 'Allow the PDF target-size mode that converts pages to images',
  },
  contactForm: { default: true, description: 'Contact form on /contact' },
} as const satisfies Record<string, { readonly default: boolean; readonly description: string }>;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;
export type FeatureFlags = Readonly<Record<FeatureFlag, boolean>>;

export const FEATURE_FLAG_NAMES = Object.keys(FEATURE_FLAGS) as [FeatureFlag, ...FeatureFlag[]];

export const featureFlagOverridesSchema = z.partialRecord(z.enum(FEATURE_FLAG_NAMES), z.boolean());

/** Builds a value for every flag; adding a flag without updating this is a type error. */
function mapFlags<T>(fn: (name: FeatureFlag) => T): Record<FeatureFlag, T> {
  return {
    commandPalette: fn('commandPalette'),
    batchQueue: fn('batchQueue'),
    languageSuggestion: fn('languageSuggestion'),
    pwa: fn('pwa'),
    pdfRasterMode: fn('pdfRasterMode'),
    contactForm: fn('contactForm'),
  };
}

export function resolveFeatureFlags(
  overrides: Readonly<Partial<Record<FeatureFlag, boolean>>>,
): FeatureFlags {
  return mapFlags((name) => overrides[name] ?? FEATURE_FLAGS[name].default);
}
