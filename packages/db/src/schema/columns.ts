/** Column helpers shared by every table definition. */
import { sql, type SQL } from 'drizzle-orm';
import { timestamp, uuid } from 'drizzle-orm/pg-core';
import { AppError } from '@formtools/shared/errors';

/** All timestamps are stored as `timestamptz` in UTC (AGENTS.md §4). */
export const TZ = { withTimezone: true, mode: 'date' } as const;

export const createdAt = () => timestamp('created_at', TZ).notNull().defaultNow();

export const updatedAt = () =>
  timestamp('updated_at', TZ)
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const primaryUuid = () => uuid('id').primaryKey().defaultRandom();

const SAFE_LITERAL = /^[A-Za-z0-9_./+-]+$/;

/**
 * Renders constant values as an SQL literal list for CHECK constraints. Values come from code
 * constants (never user input) and are still validated, because the output is raw SQL.
 */
export function literalList(values: readonly (string | number)[]): SQL {
  if (values.length === 0) {
    throw new AppError('INTERNAL', { reason: 'empty literal list in schema definition' });
  }
  const rendered = values.map((value) => {
    if (typeof value === 'number') {
      if (!Number.isSafeInteger(value)) {
        throw new AppError('INTERNAL', { reason: 'unsafe numeric literal in schema definition' });
      }
      return String(value);
    }
    if (!SAFE_LITERAL.test(value)) {
      throw new AppError('INTERNAL', { reason: 'unsafe text literal in schema definition' });
    }
    return `'${value}'`;
  });
  return sql.raw(rendered.join(', '));
}

/** Mirrors `slugSchema` from @formtools/shared (lowercase words joined by single hyphens). */
export const SLUG_PATTERN_SQL = sql.raw(`'^[a-z0-9]+(-[a-z0-9]+)*$'`);
