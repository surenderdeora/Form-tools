#!/bin/sh
# Creates the least-privilege database roles (AGENTS.md §14). The official image runs this once,
# when the data volume is empty.
#   formtools_migrator  owns the database and the public schema (runs migrations: DDL).
#   formtools_app       used by the API and worker; receives DML-only privileges from the migrate
#                       step after every migration (packages/db/src/migrate.ts).
set -eu

: "${POSTGRES_MIGRATOR_PASSWORD:?POSTGRES_MIGRATOR_PASSWORD is required}"
: "${POSTGRES_APP_PASSWORD:?POSTGRES_APP_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set migrator_password="$POSTGRES_MIGRATOR_PASSWORD" \
  --set app_password="$POSTGRES_APP_PASSWORD" <<'SQL'
CREATE ROLE formtools_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE formtools_app LOGIN PASSWORD :'app_password';
ALTER DATABASE :"DBNAME" OWNER TO formtools_migrator;
ALTER SCHEMA public OWNER TO formtools_migrator;
REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO formtools_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
