import { buildAdsTxt } from '@formtools/shared/ads';
import { getPageContext } from '@/lib/page';
import { plainTextResponse } from '@/lib/site-files';

export const dynamic = 'force-static';
export const revalidate = 3600;

/** ads.txt from Settings (AGENTS.md §9); it does not exist until there is something to declare. */
export async function GET(): Promise<Response> {
  const { settings } = await getPageContext();
  const body = buildAdsTxt(settings.ads);
  return body === null ? plainTextResponse('Not found\n', 404) : plainTextResponse(body);
}
