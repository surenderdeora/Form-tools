/** The official documents the guides cite, labelled in every locale (AGENTS.md §0.5, §8). */
import type { Locale } from '@formtools/shared/i18n';
import { OFFICIAL_SOURCES, type OfficialSource } from '@formtools/shared/official-sources';
import type { SourceLink } from '@formtools/shared/schemas/content';

function cited(source: OfficialSource, labels: Readonly<Record<Locale, string>>) {
  const link = (label: string): SourceLink => ({
    label,
    url: source.url,
    verifiedOn: source.checkedOn,
  });
  return { en: link(labels.en), hi: link(labels.hi) } as const satisfies Readonly<
    Record<Locale, SourceLink>
  >;
}

/** The scanning and upload rules of IBPS's PO/MT-XVI notice, quoted as an example. */
export const IBPS_PO_NOTICE = cited(OFFICIAL_SOURCES.ibpsPoMtXvi, {
  en: `${OFFICIAL_SOURCES.ibpsPoMtXvi.title}, Annexure III: Guidelines for Scanning and Upload of Documents`,
  hi: 'IBPS नोटिफ़िकेशन CRP PO/MT-XVI, अनुलग्नक III: दस्तावेज़ स्कैन और अपलोड करने के निर्देश (अंग्रेज़ी में)',
});
