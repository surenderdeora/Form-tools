import { getPageContext } from '@/lib/page';
import { faviconUrl } from '@/lib/site';

export const dynamic = 'force-static';
export const revalidate = 3600;

/**
 * Browsers and crawlers ask for /favicon.ico when a document links no icon (a PDF, robots.txt);
 * it leads to the current icon, uploaded or generated.
 */
export async function GET(): Promise<Response> {
  const { settings, siteUrl } = await getPageContext();
  return Response.redirect(faviconUrl(siteUrl, settings), 307);
}
