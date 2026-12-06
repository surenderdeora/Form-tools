/** Writes RFC 9457 problem documents (`application/problem+json`). */
import type { Request, Response } from 'express';
import type { AppError } from '@formtools/shared/errors';
import { PROBLEM_CONTENT_TYPE, toProblem, type ProblemFieldError } from '@formtools/shared/problem';
import { requestContext } from './context';

export interface ProblemOptions {
  readonly detail?: string;
  readonly errors?: readonly ProblemFieldError[];
  readonly retryAfterSeconds?: number;
}

export function sendProblem(
  req: Request,
  res: Response,
  error: AppError,
  options: ProblemOptions = {},
): void {
  const problem = toProblem(error, requestContext(req).requestId, options);
  if (options.retryAfterSeconds !== undefined) {
    res.setHeader('Retry-After', String(options.retryAfterSeconds));
  }
  res.status(problem.status).type(PROBLEM_CONTENT_TYPE).json(problem);
}

/** Retry-After seconds carried in an AppError's details (set by services that know it). */
export function retryAfterOf(error: AppError): number | undefined {
  const value = error.details?.retryAfterSeconds;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
}
