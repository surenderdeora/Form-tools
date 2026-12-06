/**
 * Liveness (`/healthz`: the process serves requests) and readiness (`/readyz`: PostgreSQL and
 * Valkey answer). Deploys gate on readiness; Docker restarts on failed liveness.
 */
import { z } from 'zod';
import { API_ROUTES } from '@formtools/shared/routes';
import type { DependencyProbes } from '../../deps';
import { defineRoute, type AnyRouteSpec, type HandlerInput } from '../../http/route';
import { NO_STORE } from '../public-cache';

const PROBE_TIMEOUT_MS = 2_000;

const livenessSchema = z.object({ status: z.literal('ok'), version: z.string() });
const readinessSchema = z.object({
  status: z.enum(['ready', 'unavailable']),
  checks: z.object({ database: z.enum(['up', 'down']), valkey: z.enum(['up', 'down']) }),
});
export type Readiness = z.infer<typeof readinessSchema>;

async function probe(check: () => Promise<void>): Promise<'up' | 'down'> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('probe timed out'));
    }, PROBE_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

export async function checkReadiness(probes: DependencyProbes): Promise<Readiness> {
  const [database, valkey] = await Promise.all([probe(probes.database), probe(probes.valkey)]);
  return {
    status: database === 'up' && valkey === 'up' ? 'ready' : 'unavailable',
    checks: { database, valkey },
  };
}

export function healthRoutes(probes: DependencyProbes, version: string): AnyRouteSpec[] {
  return [
    defineRoute({
      method: 'get',
      path: API_ROUTES.healthz,
      summary: 'Liveness probe',
      tags: ['system'],
      responses: {
        200: { description: 'The process is serving requests', schema: livenessSchema },
      },
      handler: ({ res }: HandlerInput<undefined, undefined, undefined>) => {
        res.setHeader('Cache-Control', NO_STORE);
        res.json({ status: 'ok', version });
      },
    }),
    defineRoute({
      method: 'get',
      path: API_ROUTES.readyz,
      summary: 'Readiness probe (PostgreSQL and Valkey)',
      tags: ['system'],
      responses: {
        200: { description: 'All dependencies answer', schema: readinessSchema },
        503: { description: 'A dependency is down', schema: readinessSchema },
      },
      handler: async ({ res }: HandlerInput<undefined, undefined, undefined>) => {
        const readiness = await checkReadiness(probes);
        res.setHeader('Cache-Control', NO_STORE);
        res.status(readiness.status === 'ready' ? 200 : 503).json(readiness);
      },
    }),
  ];
}
