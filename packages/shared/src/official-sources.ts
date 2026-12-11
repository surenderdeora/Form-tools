/**
 * The official documents the site's exam facts come from (AGENTS.md §0.5): each with its address,
 * its title as printed on it, and the day it was last read. Seeded presets and guides cite them
 * from here, so a newer notice is changed in one place.
 */
import type { DayKey } from './dates';

export interface OfficialSource {
  readonly url: string;
  /** The document's title as printed on it. */
  readonly title: string;
  /** The day it was last read against what the site says. */
  readonly checkedOn: DayKey;
}

export const OFFICIAL_SOURCES = {
  ibpsPoMtXvi: {
    url: 'https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf',
    title: 'IBPS notification CRP PO/MT-XVI',
    checkedOn: '2026-12-11',
  },
  ibpsCsaXvi: {
    url: 'https://www.ibps.in/wp-content/uploads/Notification_CRP_CSA_XVI-Final.pdf',
    title: 'IBPS notification CRP CSA-XVI',
    checkedOn: '2026-12-11',
  },
  ibpsRrbsXv: {
    url: 'https://www.ibps.in/wp-content/uploads/CRP-RRBs-XV-notification.pdf',
    title: 'IBPS notification CRP RRBs XV',
    checkedOn: '2026-12-11',
  },
} as const satisfies Readonly<Record<string, OfficialSource>>;
