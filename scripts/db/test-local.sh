#!/usr/bin/env bash
# Applies the migrations and seed to a throwaway local Postgres and runs
# supabase/tests/checks.sql. Needs Postgres 15+ binaries (initdb, pg_ctl, psql).
set -euo pipefail
cd "$(dirname "$0")/../.."
BIN="${PG_BIN:-$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
DIR=$(mktemp -d); PORT=${PG_PORT:-54329}
RUNAS=(); [ "$(id -u)" = 0 ] && { chown -R postgres "$DIR"; RUNAS=(sudo -u postgres); }
"${RUNAS[@]}" "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"${RUNAS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
trap '"${RUNAS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m fast stop >/dev/null; rm -rf "$DIR"' EXIT
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f supabase/tests/supabase-shim.sql
for f in supabase/migrations/*.sql; do echo "migrate $f"; "${PSQL[@]}" -f "$f"; done
if [ -f supabase/seed.sql ]; then
  echo "seed"; "${PSQL[@]}" -f supabase/seed.sql
  echo "seed again (idempotent)"; "${PSQL[@]}" -f supabase/seed.sql
fi
[ -f supabase/tests/checks.sql ] || { echo "migrations applied (no checks.sql yet)"; exit 0; }
"${PSQL[@]}" -f supabase/tests/checks.sql || { [ -n "${KEEP_ON_FAIL:-}" ] && { echo "db kept: psql -h $DIR -p $PORT -U postgres"; trap - EXIT; }; exit 1; }
