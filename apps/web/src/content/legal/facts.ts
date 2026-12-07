import { CONTACT_RETENTION_MONTHS } from '@formtools/shared/constants';
import { resolveFeatureFlags } from '@formtools/shared/feature-flags';
import type { PublicSettings } from '@formtools/shared/schemas/settings';
import type { LegalFacts } from './types';

function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** The facts the legal templates are filled with (AGENTS.md §5: templates filled from Settings). */
export function legalFactsFrom(settings: PublicSettings): LegalFacts {
  const { branding, legal } = settings;
  const country = optional(legal.country);
  const city = optional(legal.city);
  const officer = optional(legal.grievanceOfficerName);
  return {
    siteName: branding.siteName,
    operator: optional(legal.operatorName),
    location: city !== null && country !== null ? `${city}, ${country}` : (country ?? city),
    country,
    city,
    contactEmail: branding.contactEmail,
    grievanceOfficer:
      officer === null ? null : { name: officer, email: legal.grievanceOfficerEmail },
    // AdSense reviews the privacy policy before approval, so the disclosure appears as soon as a
    // publisher ID is set, even while ad serving is still switched off.
    advertising: settings.ads.publisherId !== null,
    anonymousId: settings.analyticsMode === 'anonymous-id',
    analyticsRetentionDays: settings.analyticsRetentionDays,
    contactRetentionMonths: CONTACT_RETENTION_MONTHS,
    turnstile: settings.turnstileSiteKey !== null,
    contactForm: resolveFeatureFlags(settings.features).contactForm,
  };
}
