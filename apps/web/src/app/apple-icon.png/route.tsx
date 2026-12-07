import { monogramIconImage } from '@/lib/brand-images';
import { getPageContext } from '@/lib/page';
import { ICON_SIZES } from '@/lib/site';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** Home-screen icon for iOS, which rounds the corners itself (ADR-0047). */
export async function GET(): Promise<Response> {
  const { settings, siteUrl } = await getPageContext();
  return monogramIconImage({
    siteName: settings.branding.siteName,
    siteUrl,
    brandColor: settings.branding.brandColor,
    size: ICON_SIZES.appleIcon,
    shape: 'square',
  });
}
