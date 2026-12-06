/**
 * Cache policy for public read endpoints. Pages are built from these responses server-side;
 * a short shared max-age absorbs bursts without keeping edits from appearing (admin changes
 * also clear the Valkey cache and trigger on-demand revalidation).
 */
export const PUBLIC_CACHE_CONTROL = 'public, max-age=60';

/** Health and diagnostic responses must never be cached anywhere. */
export const NO_STORE = 'no-store';
