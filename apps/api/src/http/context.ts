/**
 * Per-request metadata, created by the first middleware (request id + client address) and read
 * by everything after it. Stored in a WeakMap so no global type augmentation is needed.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { RequestHandler } from 'express';
import { HEADER_NAMES } from '@formtools/shared/constants';
import { resolveClientAddress, type ClientAddress } from './client-ip';

export interface RequestContext extends ClientAddress {
  readonly requestId: string;
}

const contexts = new WeakMap<IncomingMessage, RequestContext>();

/** Upstream ids (e.g. from Caddy) are reused only when they look like ids. */
const INCOMING_REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/;

export function requestContext(req: IncomingMessage): RequestContext {
  const context = contexts.get(req);
  if (context !== undefined) return context;
  // Only reachable if a handler runs before requestContextMiddleware (a wiring bug).
  const fallback: RequestContext = { requestId: randomUUID(), ip: null, country: null };
  contexts.set(req, fallback);
  return fallback;
}

export function requestContextMiddleware(
  isTrustedProxy: (address: string) => boolean,
): RequestHandler {
  return (req, res, next) => {
    const incoming = req.headers[HEADER_NAMES.requestId];
    const requestId =
      typeof incoming === 'string' && INCOMING_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    const address = resolveClientAddress(req.socket.remoteAddress, req.headers, isTrustedProxy);
    contexts.set(req, { requestId, ...address });
    res.setHeader(HEADER_NAMES.requestId, requestId);
    next();
  };
}
