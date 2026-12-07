import { buildRobotsTxt } from '@formtools/shared/seo';
import { getPageContext } from '@/lib/page';
import { plainTextResponse } from '@/lib/site-files';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** Public pages allowed; API and search disallowed; the admin path is never listed (AGENTS.md §8). */
export async function GET(): Promise<Response> {
  const { settings, siteUrl } = await getPageContext();
  return plainTextResponse(
    buildRobotsTxt(siteUrl, { blockedAgents: settings.seo.blockedCrawlers }),
  );
}
