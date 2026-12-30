#!/usr/bin/env bash
# Tests the migrations on a throwaway local Postgres. Touches no real project.
# Needs Postgres 16+ installed locally.
#
# Give it a command to also run that command against the real API server
# (PostgREST, https://github.com/PostgREST/postgrest/releases):
#   POSTGREST_BIN=/path/to/postgrest NODE_PATH=/path/to/node_modules \
#     supabase/tests/run.sh node tests/cloud-sync.integration.js
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"
dir="$(mktemp -d)"
as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
api=
trap '[ -z "$api" ] || kill "$api" 2>/dev/null || true; "${as[@]}" "$bin/pg_ctl" -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${as[@]}" "$bin/initdb" -D "$dir/db" -A trust -U postgres >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
sql() { "$bin/psql" -h "$dir" -U postgres -v ON_ERROR_STOP=1 -q -t "$@"; }
sql < "$here/base_stub.sql"
for f in "$here"/../migrations/*.sql; do
  # Create a business just before the Core migration to test upgrading one.
  if [[ "$f" == *core_operational_records.sql ]]; then
    sql -c "insert into auth.users values ('00000000-0000-0000-0000-00000000000a')" \
        -c "select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false)" \
        -c "select krakon_create_business('Existing A','GG','GBP')" >/dev/null
  fi
  sql -1 < "$f"
done
export PGOPTIONS="-c client_min_messages=notice"
cat "$here/core_records.test.sql" "$here/team.test.sql" | sql 2>&1 | grep -E 'ok -|FAIL|ERROR' | sed 's/^.*NOTICE: *//'
# Load the converter's real output as the owner, and check rates survive import.
biz="$(sql -A -c "select id from krakon_businesses where name='Existing A'")"
{ echo "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';"
  (cd "$here/../.." && node tests/cloud-records.test.js --sql "$biz")
  echo "do \$\$ begin assert (select rate_snapshot=15 and segment_rates='[15,22.5]' from krakon_timesheet_pay where timesheet_id='hours-1'), 'rates lost on import'; end \$\$;"
} | sql
echo "ok - converted app data loads into the schema"
echo "Database tests passed"

if [ $# -gt 0 ]; then
  export API_PORT="${API_PORT:-54399}" API_JWT_SECRET="local-test-secret-that-is-long-enough" TEST_PSQL="$bin/psql -h $dir -U postgres -v ON_ERROR_STOP=1 -q -t -A"
  PGRST_DB_URI="postgresql:///postgres?host=$dir&user=postgres" PGRST_SERVER_HOST=127.0.0.1 PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
    PGRST_JWT_SECRET="$API_JWT_SECRET" PGRST_SERVER_PORT="$API_PORT" PGRST_LOG_LEVEL=warn PGRST_DB_MAX_ROWS=1000 "${POSTGREST_BIN:?}" >/dev/null 2>"$dir/api.log" &
  api=$!
  sleep 1; for _ in $(seq 50); do [ "$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$API_PORT/krakon_businesses?limit=0")" = 503 ] || break; sleep 0.3; done
  (cd "$here/../.." && "$@")
fi
