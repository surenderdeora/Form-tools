/**
 * The role init script is shell and cannot import DATABASE_ROLES, so this keeps both in sync.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DATABASE_NAME, DATABASE_ROLES } from '@formtools/config/env';

const read = (relative: string): string =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

describe('database roles', () => {
  it('are the roles the PostgreSQL init script creates and grants', () => {
    const script = read('../../postgres/init/10-roles.sh');
    expect(script).toContain(`CREATE ROLE ${DATABASE_ROLES.migrator} LOGIN`);
    expect(script).toContain(`CREATE ROLE ${DATABASE_ROLES.app} LOGIN`);
    expect(script).toContain(`OWNER TO ${DATABASE_ROLES.migrator};`);
    expect(script).toContain(`GRANT CONNECT ON DATABASE :"DBNAME" TO ${DATABASE_ROLES.app};`);
  });

  it('live in the database the development services create', () => {
    expect(read('../../compose.dev.yml')).toContain(`POSTGRES_DB: ${DATABASE_NAME}`);
  });
});
