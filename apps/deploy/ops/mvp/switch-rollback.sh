#!/usr/bin/env bash
# Rolls the production switch back to the old Dokkr (/root/dokkr, Node 22), as long as the
# migration that drops the better-auth tables has not run. Run as root on dokkr-server:
#
#   bash ops/mvp/switch-rollback.sh --dry-run [dump]    prints every step, changes nothing
#   bash ops/mvp/switch-rollback.sh [--tolerant] [dump] rolls back
#
# dump defaults to /root/soroi-switch/dokkr-latest.dump from switch.sh dump.
# Steps: pm2 delete dokkr, drop the tables the new migrations made, pg_restore --clean --if-exists
# --no-owner, check the counts, start /root/dokkr on Node 22, pm2 save, health check.
# The new tables are dropped before pg_restore: ci_deploy_token, offsite_data_copy and
# app_database_access reference workspace, app and other dumped tables, so --clean cannot drop
# those while they exist.
# The drop and the restore run in one transaction that stops at the first error, so a failure
# leaves the database as it was. --tolerant runs them like the runbook instead (errors reported,
# not fatal); the checks after it still have to pass.
#
# Not done here, by hand afterwards: GitHub App URLs back to https://dokkr.kaarel.dev, MCP agents
# back to https://dokkr.kaarel.dev/mcp. The host agents fetch the old binary from the old Dokkr
# by themselves. Account's imported people, workspaces and the soroi_deploy role can stay.
# Changes made through the new Deploy after the switch are lost.
set -euo pipefail
umask 077
# shellcheck source=ops/mvp/switch-env.sh
. "$(dirname "$0")/switch-env.sh"

TOLERANT=0
DUMP=""
for arg in "$@"; do
  case $arg in
    --dry-run) DRY_RUN=1 ;;
    --tolerant) TOLERANT=1 ;;
    -*)
      sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'
      exit 2
      ;;
    *) DUMP=$arg ;;
  esac
done
DUMP=${DUMP:-$STATE/dokkr-latest.dump}

step "rollback to the old Dokkr$([ "$DRY_RUN" = 1 ] && echo ' (dry run)')"
require_user
load_node
load_dokkr_url

[ -s "$DUMP" ] || die "Dump $DUMP is missing."
pg_restore -l "$DUMP" >/dev/null || die "Dump $DUMP cannot be read."
ok "dump $(readlink -f "$DUMP")"
[ -f "$OLD/ops/mvp/pm2.config.cjs" ] && [ -f "$OLD/.output/server/index.mjs" ] || die "The old build is missing in $OLD."
ok "old build exists in $OLD"

# The Node that ran the old Dokkr, recorded by preflight. Else the version in /root/dokkr/.nvmrc.
OLD_NODE=$(cat "$STATE/old-node" 2>/dev/null || true)
if [ "${OLD_NODE:0:1}" != / ] || [ ! -x "$OLD_NODE" ]; then
  set +eu
  OLD_NODE=$(nvm which "$(cat "$OLD/.nvmrc")" 2>/dev/null)
  set -eu
fi
[ -n "$OLD_NODE" ] && [ -x "$OLD_NODE" ] || die "Cannot find the old Node (expected 22)."
case $("$OLD_NODE" --version) in
  v22.*) ok "old Node $OLD_NODE ($("$OLD_NODE" --version))" ;;
  *) die "$OLD_NODE is $("$OLD_NODE" --version), expected v22." ;;
esac

# Tables in the database that the dump does not have. Only the switch's own tables may be dropped.
dumped=$(pg_restore -l "$DUMP" | awk '$4 == "TABLE" && $5 == "public" { print $6 }' | sort)
live=$(dokkr_sql "select tablename from pg_tables where schemaname = 'public' order by 1" | sort)
extra=$(comm -13 <(printf '%s\n' "$dumped") <(printf '%s\n' "$live") | grep -v '^$' || true)
for table in $extra; do
  printf '%s\n' "${NEW_TABLES[@]}" | grep -qxF "$table" || die "Table $table is not in the dump and not one of the switch's tables. Stop and look."
done
if [ -n "$extra" ]; then ok "tables to drop before the restore: $(tr '\n' ' ' <<<"$extra")"; else ok "no tables to drop"; fi

act "pm2 delete dokkr" bash -c "'$PM2' delete dokkr || true"

# The drop and the restore run as one script in one psql transaction (-1), so a failure changes
# nothing. --tolerant runs the script without the transaction and without stopping at errors.
drop_sql=""
[ -z "$extra" ] || drop_sql="drop table $(paste -sd, <<<"$extra");"
psql_flags=(-X -q)
[ "$TOLERANT" = 1 ] || psql_flags+=(-1 -v ON_ERROR_STOP=1)
if [ "$DRY_RUN" = 1 ]; then
  printf 'would run in psql %s: %s pg_restore --clean --if-exists --no-owner of the dump\n' "${psql_flags[*]}" "$drop_sql"
else
  printf 'run   %s restore of the dump (psql %s)\n' "$drop_sql" "${psql_flags[*]}"
  # The whole script is written first: psql -1 would commit a script that pg_restore cut short.
  script="$STATE/rollback-restore.sql"
  trap 'rm -f "$script"' EXIT
  {
    printf '%s\n' "$drop_sql"
    pg_restore --clean --if-exists --no-owner -f - "$DUMP"
  } >"$script" || die "pg_restore could not read the dump. Nothing changed in the database."
  (
    pg_env "$DOKKR_URL"
    psql "${psql_flags[@]}" -d "$PGDATABASE" -f "$script" >/dev/null
  ) || {
    [ "$TOLERANT" = 1 ] || die "The restore failed and rolled back: the database is as it was. Read the error; --tolerant runs it like the runbook."
    warn "the restore reported errors (--tolerant); the checks below decide"
  }
fi

if [ "$DRY_RUN" = 0 ]; then
  count=$(journal_count)
  [ "$count" = "$JOURNAL_BEFORE" ] || die "The journal has $count rows after the restore, expected $JOURNAL_BEFORE."
  ok "journal has $count rows"
  for table in "${NEW_TABLES[@]}"; do
    [ "$(dokkr_sql "select to_regclass('public.$table') is null")" = t ] || die "Table $table still exists."
  done
  ok "the switch's tables are gone"
  [ "$(dokkr_sql "select to_regclass('public.workspace_member') is not null")" = t ] || die "workspace_member is missing."
  ok "workspace_member is back"
  if [ -f "$STATE/counts-before.txt" ]; then
    compare_counts "$STATE/counts-before.txt"
    [ "$FAILED" = 0 ] || die "Counts differ from before the switch."
  fi
fi

cd "$OLD"
act "pm2 start the old Dokkr from $OLD" env DOKKR_NODE="$OLD_NODE" "$PM2" start ops/mvp/pm2.config.cjs --only dokkr
act "pm2 save" "$PM2" save
[ "$DRY_RUN" = 1 ] && exit 0

IFS=$'\t' read -r status cwd _ _ <<<"$(pm2_dokkr)"
[ "$cwd" = "$OLD" ] || die "pm2 dokkr runs from $cwd."
ok "pm2 dokkr is $status from $OLD"
body=""
for _ in $(seq 1 45); do
  body=$(health_of "http://127.0.0.1:$PORT/api/health")
  [ -n "$body" ] && break
  sleep 2
done
[ -n "$body" ] || die "The old Dokkr did not answer in 90 s: $PM2 logs dokkr"
ok "health $body"
printf '\nrollback done. Now by hand: GitHub App URLs and MCP agents back to https://%s.\n' "$OLD_DOMAIN"
printf 'The host agents switch back to the old binary within a few polls; check app_server.host_protocol.\n'
