/**
 * Receiving side of on-demand revalidation (ADR-0033). The API signs the request; this verifies
 * it and marks the public data and every static page stale so the next visit renders fresh HTML.
 */
import { HEADER_NAMES } from '@formtools/shared/constants';
import { AppError, type ErrorCode } from '@formtools/shared/errors';
import { PROBLEM_CONTENT_TYPE, toProblem } from '@formtools/shared/problem';
import {
  REVALIDATION,
  revalidationRequestSchema,
  verifyRevalidation,
  type PublicDataTag,
} from '@formtools/shared/revalidation';

export interface RevalidationDeps {
  readonly secret: string;
  readonly revalidateTags: (tags: readonly PublicDataTag[]) => void;
  readonly revalidateAllPages: () => void;
  readonly requestId: () => string;
  readonly now?: () => number;
}

function problemResponse(code: ErrorCode, requestId: string, detail: string): Response {
  const problem = toProblem(new AppError(code), requestId, { detail });
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE, 'cache-control': 'no-store' },
  });
}

export async function handleRevalidation(
  request: Request,
  deps: RevalidationDeps,
): Promise<Response> {
  const requestId = deps.requestId();
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > REVALIDATION.maxBodyBytes) {
    return problemResponse('PAYLOAD_TOO_LARGE', requestId, 'revalidation body too large');
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > REVALIDATION.maxBodyBytes) {
    return problemResponse('PAYLOAD_TOO_LARGE', requestId, 'revalidation body too large');
  }
  const verdict = await verifyRevalidation(
    deps.secret,
    body,
    {
      timestamp: request.headers.get(HEADER_NAMES.revalidateTimestamp),
      signature: request.headers.get(HEADER_NAMES.revalidateSignature),
    },
    deps.now?.() ?? Date.now(),
  );
  if (verdict !== 'ok') {
    return problemResponse('UNAUTHENTICATED', requestId, `revalidation signature ${verdict}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return problemResponse('BAD_REQUEST', requestId, 'body is not JSON');
  }
  const parsed = revalidationRequestSchema.safeParse(json);
  if (!parsed.success) {
    return problemResponse('VALIDATION_FAILED', requestId, 'unknown revalidation tags');
  }
  deps.revalidateTags(parsed.data.tags);
  deps.revalidateAllPages();
  return Response.json(
    { revalidated: true, tags: parsed.data.tags },
    { headers: { 'cache-control': 'no-store' } },
  );
}
