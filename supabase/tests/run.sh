#!/usr/bin/env bash
# Tests the migrations on a throwaway local Postgres. Touches no real project.
# Needs Postgres 16+ installed locally.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"
dir="$(mktemp -d)"
as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
trap '"${as[@]}" "$bin/pg_ctl" -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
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
sql < "$here/core_records.test.sql" 2>&1 | grep -E 'ok -|FAIL|ERROR' | sed 's/^.*NOTICE: *//'
# Load the converter's real output as the owner, and check rates survive import.
biz="$(sql -A -c "select id from krakon_businesses where name='Existing A'")"
{ echo "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';"
  (cd "$here/../.." && node tests/cloud-records.test.js --sql "$biz")
  echo "do \$\$ begin assert (select rate_snapshot=15 and segment_rates='[15,22.5]' from krakon_timesheet_pay where timesheet_id='hours-1'), 'rates lost on import'; end \$\$;"
} | sql
echo "ok - converted app data loads into the schema"
echo "Database tests passed"
