import { randomUUID } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { SITE_FILES } from '@formtools/shared/routes';
import { handleRevalidation } from '@/lib/revalidation';
import { serverEnv } from '@/lib/server-env';

/** HMAC-signed on-demand revalidation from the API and the post-deploy warmup (ADR-0033). */
export function POST(request: Request): Promise<Response> {
  return handleRevalidation(request, {
    secret: serverEnv().REVALIDATE_SECRET,
    requestId: randomUUID,
    revalidateTags: (tags) => {
      // The caller changed the data just now, so the next visit waits for fresh data instead of
      // seeing the old version once (stale-while-revalidate).
      for (const tag of tags) revalidateTag(tag, { expire: 0 });
    },
    revalidateAllPages: () => {
      revalidatePath('/[locale]', 'layout');
      for (const file of Object.values(SITE_FILES)) revalidatePath(file);
    },
  });
}
