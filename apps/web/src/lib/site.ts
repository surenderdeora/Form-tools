/**
 * Brand-dependent URLs and values derived from Settings. Nothing about the brand is hardcoded
 * (AGENTS.md §1): before setup the neutral placeholder name and a generated monogram are used.
 */
import { absoluteUrl, SITE_FILES, type AppPath } from '@formtools/shared/routes';
import type { PublicSettings } from '@formtools/shared/schemas/settings';

/** The share image size Open Graph and X recommend for large cards. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** Generated icons: 192 px for browsers and Android, 180 px for iOS home screens. */
export const ICON_SIZES = { icon: 192, appleIcon: 180 } as const;

/** Cache-busting version for generated brand images, so social networks refetch after edits. */
export function brandVersion(settings: PublicSettings): string {
  const time = Date.parse(settings.updatedAt);
  return Number.isFinite(time) ? time.toString(36) : '0';
}

function generatedUrl(siteUrl: string, path: AppPath, settings: PublicSettings): string {
  return `${absoluteUrl(siteUrl, path)}?v=${brandVersion(settings)}`;
}

/** Uploaded media paths are validated as `/media/<hash>.<ext>` by the settings schema. */
export function mediaUrl(siteUrl: string, mediaPath: string): string {
  return `${siteUrl}${mediaPath.startsWith('/') ? '' : '/'}${mediaPath}`;
}

/** Default share image: the uploaded one, else the generated brand card. */
export function ogImageUrl(siteUrl: string, settings: PublicSettings): string {
  const uploaded = settings.branding.ogImage;
  return uploaded === null
    ? generatedUrl(siteUrl, SITE_FILES.ogImage, settings)
    : mediaUrl(siteUrl, uploaded);
}

export function faviconUrl(siteUrl: string, settings: PublicSettings): string {
  const uploaded = settings.branding.favicon;
  return uploaded === null
    ? generatedUrl(siteUrl, SITE_FILES.icon, settings)
    : mediaUrl(siteUrl, uploaded);
}

export function appleIconUrl(siteUrl: string, settings: PublicSettings): string {
  const uploaded = settings.branding.favicon;
  return uploaded === null
    ? generatedUrl(siteUrl, SITE_FILES.appleIcon, settings)
    : mediaUrl(siteUrl, uploaded);
}

/** Logo for a theme: the theme's own upload, else the other theme's, else null (monogram). */
export function logoFor(settings: PublicSettings, theme: 'light' | 'dark'): string | null {
  const { logoLight, logoDark } = settings.branding;
  return theme === 'dark' ? (logoDark ?? logoLight) : (logoLight ?? logoDark);
}
