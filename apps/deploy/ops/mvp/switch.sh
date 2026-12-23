#!/usr/bin/env bash
# The production switch from the old Dokkr (/root/dokkr, Node 22) to Soroi Deploy
# (/root/soroi/apps/deploy, Node 24, https://deploy.soroi.dev). docs/plans/deploy-central-login.md
# ("Production switch") explains each step. Run as root on dokkr-server from /root/soroi/apps/deploy,
# one phase at a time, and read every line before the next phase:
#
#   bash ops/mvp/switch.sh [--dry-run] preflight <sha> <sha256>   checks only, no downtime
#   bash ops/mvp/switch.sh [--dry-run] prepare <sha> <sha256>     packages + release, no downtime
#   bash ops/mvp/switch.sh [--dry-run] site                       adds deploy.soroi.dev to local-sites.json
#   bash ops/mvp/switch.sh [--dry-run] stop                       Deploy is down from here
#   bash ops/mvp/switch.sh [--dry-run] dump
#   bash ops/mvp/switch.sh [--dry-run] migrate
#   bash ops/mvp/switch.sh [--dry-run] import [--apply]
#   bash ops/mvp/switch.sh [--dry-run] roles
#   bash ops/mvp/switch.sh [--dry-run] start                      Deploy is up again
#   bash ops/mvp/switch.sh check                                  run it until every line is ok
#
# Rollback: ops/mvp/switch-rollback.sh.
# import takes the only person in the old database as the owner. SWITCH_OWNER_EMAIL=<e-mail>
# names the owner instead (pnpm identity:import --owner).
#
# Apps keep running all the time. This script never restarts, deploys or touches an app container,
# Caddy or apps-1. After start, both host agents fetch the new agent binary by themselves (Deploy
# serves a different sha256) and restart. At its start an agent loads its Caddy config again with
# the same routes, a reload that keeps connections, so Rehviekspress on apps-1 stays up. check
# confirms it answers.
set -euo pipefail
umask 077
# shellcheck source=ops/mvp/switch-env.sh
. "$(dirname "$0")/switch-env.sh"

usage() {
  sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

# The old Dokkr must be the running pm2 process "dokkr", started from /root/dokkr.
old_is_running() {
  local status cwd interpreter pid
  IFS=$'\t' read -r status cwd interpreter pid <<<"$(pm2_dokkr)"
  if [ "$status" = online ] && [ "$cwd" = "$OLD" ]; then
    ok "pm2 dokkr is online from $OLD (pid $pid, node $("$interpreter" --version 2>/dev/null || echo '?'))"
    return 0
  fi
  fail "pm2 dokkr is \"$status\" from \"${cwd:-?}\", expected online from $OLD"
  return 1
}

check_release() {
  local sha=$1 sum=$2 release="$BASE/soroi-deploy-release-$sha.tgz"
  if [ ! -f "$release" ]; then
    fail "release $release is missing (gh workflow run deploy-release -R soroistack/soroi -f upload=true)"
    return
  fi
  local actual
  actual=$(sha256sum "$release" | cut -d' ' -f1)
  if [ "$actual" = "$sum" ]; then
    ok "release $(basename "$release") has sha256 $sum"
  else
    fail "release sha256 is $actual, expected $sum"
  fi
}

check_env_file() {
  local file="$NEW/.env"
  if [ ! -f "$file" ]; then
    fail "$file is missing (copy /root/dokkr/.env and set the switch values)"
    return
  fi
  if [ "$(stat -c %a "$file")" = 600 ]; then ok "$file has mode 600"; else fail "$file has mode $(stat -c %a "$file"), expected 600"; fi
  local key want value
  for pair in "BASE_URL=https://$NEW_DOMAIN" SOROI_DOMAIN=soroi.dev VITE_SOROI_DOMAIN=soroi.dev APP_ENV=production VITE_APP_ENV=production; do
    key=${pair%%=*} want=${pair#*=}
    value=$(env_get "$file" "$key")
    if [ "$value" = "$want" ]; then ok ".env $key=$want"; else fail ".env $key is \"$value\", expected $want"; fi
  done
  local secret
  secret=$(env_get "$file" AUTH_SECRET)
  if [ "${#secret}" -ge 32 ]; then ok ".env AUTH_SECRET is set (${#secret} characters)"; else fail ".env AUTH_SECRET has ${#secret} characters, needs 32"; fi
  local binary
  binary=$(env_get "$file" AGENT_BINARY_PATH)
  case $binary in
    "") ok ".env AGENT_BINARY_PATH is unset: Deploy serves agent/dist/dokkr-agent from $NEW" ;;
    "$OLD"*) fail ".env AGENT_BINARY_PATH points into $OLD: agents would never get host protocol 8" ;;
    *) warn ".env AGENT_BINARY_PATH is $binary" ;;
  esac
  local identity
  identity=$(env_get "$file" IDENTITY_DATABASE_URL)
  if [ -z "$identity" ]; then
    fail ".env IDENTITY_DATABASE_URL is missing"
  else
    ok ".env IDENTITY_DATABASE_URL is set: role $(url_part "$identity" user) at $(url_part "$identity" host):$(url_part "$identity" port)/$(url_part "$identity" database)"
  fi
  if [ "$(env_get "$file" POSTGRES_URL)" = "$(env_get "$OLD/.env" POSTGRES_URL)" ]; then
    ok ".env POSTGRES_URL is the same as in $OLD/.env"
  else
    fail ".env POSTGRES_URL differs from $OLD/.env: both must use the same Dokkr database"
  fi
}

# Deploys or plans in flight would be cut off, and changes after the dump would be lost on rollback.
check_quiet() {
  local row
  row=$(dokkr_sql "select count(*) from deployment where status in ('queued', 'building', 'releasing')")
  if [ "$row" = 0 ]; then ok "no deploy is queued or running"; else fail "$row deploys are queued or running"; fi
  row=$(dokkr_sql "select count(*) from operation_plan where status in ('approved', 'executing')
    or (status = 'pending' and expires_at > now())")
  if [ "$row" = 0 ]; then ok "no plan is waiting, approved or running"; else fail "$row plans are waiting for approval, approved or running"; fi
  row=$(dokkr_sql "select count(*) from agent_command where status = 'sent'")
  if [ "$row" = 0 ]; then ok "no agent command is running"; else fail "$row agent commands are running (status sent)"; fi
  row=$(dokkr_sql "select count(*) from agent_command where status = 'pending'")
  if [ "$row" = 0 ]; then ok "no agent command is queued"; else warn "$row agent commands are queued; they run after the switch"; fi
  row=$(dokkr_sql "select count(*) from app_move where status in ('running', 'rolling_back')")
  if [ "$row" = 0 ]; then ok "no app move is running"; else fail "$row app moves are running"; fi
}

check_time() {
  local hour minute
  hour=$(date -u +%H) minute=$(date -u +%M)
  if [ "$hour" = 01 ]; then
    fail "it is $hour:$minute UTC: nightly copies run 01:00-02:00 UTC"
  elif [ "$hour" = 00 ] && [ "$minute" -ge 15 ]; then
    warn "it is $hour:$minute UTC: the switch must be done before 01:00 UTC"
  else
    ok "time $hour:$minute UTC is outside 01:00-02:00 UTC"
  fi
}

check_memory() {
  local mb
  mb=$(awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo)
  if [ "$mb" -ge "$MIN_FREE_MB" ]; then ok "$mb MB memory available"; else fail "$mb MB memory available, needs $MIN_FREE_MB"; fi
}

check_migrations_before() {
  local count pending
  count=$(journal_count)
  if [ "$count" = "$JOURNAL_BEFORE" ]; then ok "journal has $count rows"; else fail "journal has $count rows, expected $JOURNAL_BEFORE"; fi
  pending=$(pending_migrations)
  if [ "$pending" = "${NEW_MIGRATIONS[*]}" ]; then
    ok "migrate will apply exactly: $pending"
  else
    fail "migrate would apply \"$pending\", expected \"${NEW_MIGRATIONS[*]}\" (update NEW_MIGRATIONS in switch-env.sh only after a review)"
  fi
}

check_local_sites() {
  if "$NODE24" -e '
    const sites = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    if (!Array.isArray(sites)) process.exit(1);
    if (!sites.some((s) => s.domain === process.argv[2])) process.exit(2);
  ' "$LOCAL_SITES" "$OLD_DOMAIN" 2>/dev/null; then
    ok "$LOCAL_SITES is a valid list with $OLD_DOMAIN"
  else
    fail "$LOCAL_SITES is not valid JSON or has no $OLD_DOMAIN"
  fi
}

preflight() {
  [ $# = 2 ] || usage
  local sha=$1 sum=$2
  step "preflight for $sha"
  require_user
  load_node
  if [ "$("$NODE24" --version)" = "v$NODE_VERSION" ]; then ok "node $NODE_VERSION: $NODE24"; else fail "$NODE24 is $("$NODE24" --version), expected v$NODE_VERSION"; fi
  load_dokkr_url
  check_time
  check_memory
  check_release "$sha" "$sum"
  old_is_running || true
  [ -f "$OLD/ops/mvp/pm2.config.cjs" ] && [ -f "$OLD/.output/server/index.mjs" ] &&
    ok "rollback can start the old build: $OLD/.output and $OLD/ops/mvp/pm2.config.cjs exist" ||
    fail "the old build or its pm2 config is missing in $OLD: rollback could not start it"
  if [ "$(git -C "$REPO" rev-parse HEAD)" = "$sha" ]; then
    ok "$REPO is checked out at $sha"
  else
    fail "$REPO is at $(git -C "$REPO" rev-parse HEAD), expected $sha (git -C $REPO checkout --detach $sha)"
  fi
  check_env_file
  local version server
  version=$(pg_dump --version | grep -oE '[0-9]+' | head -1)
  server=$(dokkr_sql 'show server_version_num')
  if [ "$version" -ge "$((server / 10000))" ]; then
    ok "pg_dump $version can dump the Dokkr database (server $((server / 10000)))"
  else
    fail "pg_dump $version is older than the Dokkr database server $((server / 10000))"
  fi
  check_quiet
  check_migrations_before
  local users
  if users=$(account_sql 'select count(*) from auth.users' 2>/dev/null); then
    ok "Account database \"$ACCOUNT_DB\" answers in $PG_CONTAINER ($users users)"
  else
    fail "cannot read auth.users in $PG_CONTAINER database $ACCOUNT_DB"
  fi
  check_local_sites
  local free
  free=$(df -Pm "$BASE" | awk 'NR == 2 { print $4 }')
  if [ "$free" -ge 1024 ]; then ok "$free MB free disk in $BASE"; else fail "$free MB free disk in $BASE, needs 1024"; fi
  local ip
  ip=$(getent ahostsv4 "$NEW_DOMAIN" | awk 'NR == 1 { print $1 }')
  if [ -n "$ip" ] && ip -o -4 addr show | awk '{ sub("/.*", "", $4); print $4 }' | grep -qxF "$ip"; then
    ok "$NEW_DOMAIN resolves to this server ($ip)"
  else
    fail "$NEW_DOMAIN resolves to \"$ip\", not to this server"
  fi
  if [ "$FAILED" = 1 ]; then
    printf '\npreflight FAILED. Fix every FAIL line, then run it again.\n'
    exit 1
  fi
  if [ "$DRY_RUN" = 0 ]; then
    mkdir -p "$STATE"
    IFS=$'\t' read -r _ _ interpreter _ <<<"$(pm2_dokkr)"
    printf '%s\n' "$interpreter" >"$STATE/old-node"
  else
    printf 'would record the old Node path in %s/old-node\n' "$STATE"
  fi
  printf '\npreflight ok.\n'
}

prepare() {
  [ $# = 2 ] || usage
  local sha=$1 sum=$2 release="$BASE/soroi-deploy-release-$1.tgz"
  step "prepare $sha (no downtime)"
  require_user
  load_node
  check_release "$sha" "$sum"
  [ "$FAILED" = 0 ] || die "The release does not match."
  # The script runs from this checkout, so it never checks out another commit under itself.
  [ "$(git -C "$REPO" rev-parse HEAD)" = "$sha" ] || die "Check out $sha first: git -C $REPO fetch origin && git -C $REPO checkout --detach $sha"
  git -C "$REPO" fetch -q origin
  git -C "$REPO" merge-base --is-ancestor "$sha" origin/main || die "$sha is not on origin/main."
  ok "$sha is on origin/main"
  [ -z "$(git -C "$REPO" status --porcelain --untracked-files=no)" ] || die "$REPO has uncommitted changes."
  ok "$REPO has no local changes"
  local status cwd
  IFS=$'\t' read -r status cwd _ _ <<<"$(pm2_dokkr)"
  [ "$cwd" != "$NEW" ] || die "pm2 dokkr already runs from $NEW ($status)."
  cd "$NEW"
  # The same install lines as ops/mvp/deploy.sh.
  act "build @soroi/auth" bash -c 'cd ../../packages/auth && bun x bun@1.4.4 install --frozen-lockfile && bun x bun@1.4.4 run --filter @soroi/auth build'
  act "install packages/mcp" bash -c 'cd ../../packages/mcp && corepack pnpm install --frozen-lockfile'
  act "install packages/suite" bash -c 'cd ../../packages/suite && corepack pnpm install --frozen-lockfile'
  act "install packages/ui" bash -c 'cd ../../packages/ui && corepack pnpm install --frozen-lockfile'
  act "install apps/deploy" corepack pnpm install --frozen-lockfile
  act "unpack the release next to the current build" bash -c "rm -rf .output-next && tar -xzf '$release'"
  if [ "$DRY_RUN" = 0 ]; then
    [ "$(cat .output-next/COMMIT)" = "$sha" ] || die "The release is for $(cat .output-next/COMMIT), not $sha."
    ok "release COMMIT is $sha"
    [ -x agent/dist/dokkr-agent ] || die "agent/dist/dokkr-agent is missing after unpacking."
    ok "agent binary sha256 $(sha256sum agent/dist/dokkr-agent | cut -c1-12)…"
  fi
  # Nothing runs from this folder yet, so the swap costs no downtime. The tar stays for a retry.
  act "make the release the live build of $NEW" bash -c 'rm -rf .output-prev && { [ ! -d .output ] || mv .output .output-prev; } && mv .output-next .output'
  printf '\nprepare ok. Old Dokkr still runs.\n'
}

site() {
  step "local site $NEW_DOMAIN"
  require_user
  load_node
  check_local_sites
  [ "$FAILED" = 0 ] || die "Fix $LOCAL_SITES by hand first."
  local changed
  changed=$(DRY="$DRY_RUN" UPSTREAM="127.0.0.1:$PORT" "$NODE24" -e '
    const fs = require("node:fs");
    const [file, domain] = process.argv.slice(1);
    const upstream = process.env.UPSTREAM;
    const sites = JSON.parse(fs.readFileSync(file, "utf8"));
    const same = sites.find((s) => s.domain === domain);
    if (same) {
      if (same.upstream !== upstream) throw new Error(`${domain} points at ${same.upstream}`);
      console.log("present");
      process.exit(0);
    }
    const next = [...sites, { domain, upstream }];
    const text = `${JSON.stringify(next, null, 2)}\n`;
    JSON.parse(text);
    if (process.env.DRY === "1") console.log(`would write ${JSON.stringify(next)}`);
    else {
      const info = fs.statSync(file);
      fs.copyFileSync(file, `${file}.before-switch`);
      fs.writeFileSync(`${file}.tmp`, text);
      fs.chmodSync(`${file}.tmp`, info.mode & 0o777);
      fs.chownSync(`${file}.tmp`, info.uid, info.gid);
      fs.renameSync(`${file}.tmp`, file);
      console.log("added");
    }
  ' "$LOCAL_SITES" "$NEW_DOMAIN")
  case $changed in
    present) ok "$NEW_DOMAIN is already in $LOCAL_SITES" ;;
    added) ok "added $NEW_DOMAIN -> 127.0.0.1:$PORT to $LOCAL_SITES (copy: $LOCAL_SITES.before-switch)" ;;
    *) printf '%s\n' "$changed" ;;
  esac
  check_local_sites
  # Caddy reads the file only when the agent starts or deploys an app. The agent restarts by
  # itself after start, when it fetches the new binary, so run this phase before start.
  printf '\nsite ok. Caddy serves %s after the agent restarts.\n' "$NEW_DOMAIN"
}

stop() {
  step "stop the old Dokkr (Deploy is down from here)"
  require_user
  load_node
  load_dokkr_url
  check_quiet
  [ "$FAILED" = 0 ] || die "Wait until nothing runs."
  old_is_running || die "The old Dokkr does not run from $OLD."
  act "pm2 stop dokkr" "$PM2" stop dokkr
  [ "$DRY_RUN" = 1 ] && return
  local status
  IFS=$'\t' read -r status _ _ _ <<<"$(pm2_dokkr)"
  [ "$status" = stopped ] || die "pm2 dokkr is $status after stop."
  ok "pm2 dokkr is stopped"
  sleep 2
  if [ -z "$(health_of "http://127.0.0.1:$PORT/api/health")" ]; then ok "nothing answers on port $PORT"; else die "port $PORT still answers."; fi
  printf '\nstop ok. Next: dump.\n'
}

dump() {
  step "dump both databases"
  require_user
  load_node
  load_dokkr_url
  # The dump comes after stop, so a rollback loses nothing the old Dokkr wrote.
  local status
  IFS=$'\t' read -r status _ _ _ <<<"$(pm2_dokkr)"
  [ "$status" = stopped ] || die "Run stop first: pm2 dokkr is $status."
  local count
  count=$(journal_count)
  [ "$count" = "$JOURNAL_BEFORE" ] || die "The journal has $count rows, not $JOURNAL_BEFORE: this is not the database before the switch."
  local stamp
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  if [ "$DRY_RUN" = 1 ]; then
    printf 'would dump Dokkr to %s/dokkr-%s.dump and Account to %s/account-%s.dump\n' "$STATE" "$stamp" "$STATE" "$stamp"
    printf 'would write the counts before the switch to %s/counts-before.txt:\n' "$STATE"
    dokkr_sql "$COUNTS_SQL"
    return
  fi
  mkdir -p "$STATE"
  (
    pg_env "$DOKKR_URL"
    pg_dump -Fc -f "$STATE/dokkr-$stamp.dump" "$PGDATABASE"
  )
  "$DOCKER" exec -u postgres "$PG_CONTAINER" pg_dump -Fc "$ACCOUNT_DB" >"$STATE/account-$stamp.dump"
  local file tables
  for file in "$STATE/dokkr-$stamp.dump" "$STATE/account-$stamp.dump"; do
    # Account's dump comes from the container's newer pg_dump; the host's pg_restore cannot read it.
    if [ "$file" = "$STATE/account-$stamp.dump" ]; then
      tables=$("$DOCKER" exec -i "$PG_CONTAINER" pg_restore -l <"$file" | grep -c ' TABLE DATA ' || true)
    else
      tables=$(pg_restore -l "$file" | grep -c ' TABLE DATA ' || true)
    fi
    [ "$tables" -gt 0 ] || die "$file has no table data."
    ok "$(basename "$file"): $(du -h "$file" | cut -f1), $tables tables with data"
  done
  ln -sfn "dokkr-$stamp.dump" "$STATE/dokkr-latest.dump"
  ln -sfn "account-$stamp.dump" "$STATE/account-latest.dump"
  dokkr_sql "$COUNTS_SQL" >"$STATE/counts-before.txt"
  ok "counts before the switch: $(tr '\t\n' '= ' <"$STATE/counts-before.txt")"
  printf '\ndump ok. Rollback restores %s/dokkr-latest.dump.\n' "$STATE"
}

migrate() {
  step "migrate Dokkr's database"
  require_user
  load_node
  load_dokkr_url
  local status
  IFS=$'\t' read -r status _ _ _ <<<"$(pm2_dokkr)"
  [ "$status" = stopped ] || die "pm2 dokkr is $status: run stop and dump first."
  [ -s "$STATE/dokkr-latest.dump" ] || [ "$DRY_RUN" = 1 ] || die "No dump in $STATE: run dump first."
  check_migrations_before
  [ "$FAILED" = 0 ] || die "The journal is not what this switch expects."
  cd "$NEW"
  act "pnpm db:migrate" corepack pnpm db:migrate
  [ "$DRY_RUN" = 1 ] && return
  # drizzle-kit ends its output without a newline.
  printf '\n'
  local count
  count=$(journal_count)
  [ "$count" = "$JOURNAL_AFTER" ] || die "The journal has $count rows after migrate, expected $JOURNAL_AFTER."
  ok "journal has $count rows ($JOURNAL_BEFORE -> $JOURNAL_AFTER)"
  local newest expected
  newest=$(dokkr_sql "select created_at from drizzle.__drizzle_migrations order by created_at desc limit ${#NEW_MIGRATIONS[@]}" | sort | tr '\n' ' ')
  expected=$("$NODE24" -e '
    const j = JSON.parse(require("node:fs").readFileSync("drizzle/meta/_journal.json", "utf8"));
    const tags = process.argv.slice(1);
    console.log(j.entries.filter((e) => tags.includes(e.tag)).map((e) => e.when).sort().join(" ") + " ");
  ' "${NEW_MIGRATIONS[@]}")
  [ "$newest" = "$expected" ] || die "The newest journal rows are not ${NEW_MIGRATIONS[*]}."
  ok "the newest journal rows are ${NEW_MIGRATIONS[*]}"
  local table
  for table in "${NEW_TABLES[@]}"; do
    [ "$(dokkr_sql "select to_regclass('public.$table') is not null")" = t ] || die "Table $table is missing."
  done
  ok "tables ${NEW_TABLES[*]} exist"
  [ "$(dokkr_sql "select to_regclass('public.workspace_member') is null")" = t ] || die "workspace_member still exists."
  ok "workspace_member is gone"
  printf '\nmigrate ok. Next: import.\n'
}

import() {
  local apply=0
  [ "${1:-}" = --apply ] && apply=1
  step "import people into Soroi Account$([ "$apply" = 1 ] && echo ' (apply)' || echo ' (dry run)')"
  require_user
  load_node
  load_dokkr_url
  [ "$(journal_count)" = "$JOURNAL_AFTER" ] || die "Run migrate first."
  local identity role
  identity=$(env_get "$NEW/.env" IDENTITY_DATABASE_URL)
  role=$(url_part "$identity" user)
  # The import writes auth.users, auth.workspaces and auth.members. soroi_deploy may only read.
  [ "$role" != soroi_deploy ] || die "IDENTITY_DATABASE_URL uses soroi_deploy. The import needs Account's own role."
  ok "IDENTITY_DATABASE_URL uses role $role"
  # Without --owner the import takes the only person in the old database.
  local args=()
  [ -n "${SWITCH_OWNER_EMAIL:-}" ] && args=(--owner "$SWITCH_OWNER_EMAIL")
  cd "$NEW"
  if [ "$apply" = 0 ]; then
    act "pnpm identity:import (dry run, writes nothing)" corepack pnpm identity:import "${args[@]}"
    [ "$DRY_RUN" = 1 ] || date -u +%FT%TZ >"$STATE/import-dry-run"
    printf '\nimport dry run ok. Read the report, then: switch.sh import --apply\n'
  else
    [ -f "$STATE/import-dry-run" ] || [ "$DRY_RUN" = 1 ] || die "Run import without --apply first and read its report."
    act "pnpm identity:import --apply" corepack pnpm identity:import "${args[@]}" --apply
    printf '\nimport ok. Next: roles.\n'
  fi
}

roles() {
  step "database role soroi_deploy"
  require_user
  load_node
  local file="$NEW/.env" identity
  identity=$(env_get "$file" IDENTITY_DATABASE_URL)
  local host port database
  host=$(url_part "$identity" host) port=$(url_part "$identity" port) database=$(url_part "$identity" database)
  [ "$(url_part "$identity" user)" != soroi_deploy ] || die "IDENTITY_DATABASE_URL already uses soroi_deploy. Nothing to do."
  [ -f "$STATE/import-dry-run" ] || [ "$DRY_RUN" = 1 ] || die "Run import first."
  if [ "$DRY_RUN" = 1 ]; then
    printf 'would generate a password, run %s/ops/launch/roles.sql in %s database %s with it,\n' "$REPO" "$PG_CONTAINER" "$ACCOUNT_DB"
    printf 'would set IDENTITY_DATABASE_URL=postgres://soroi_deploy:<new>@%s:%s/%s in %s\n' "$host" "$port" "$database" "$file"
    return
  fi
  local password output
  password=$(openssl rand -hex 32)
  # The password goes through stdin, so it is not in ps or in the shell history.
  if ! output=$({
    printf '\\set deploy_password %s\n' "$password"
    cat "$REPO/ops/launch/roles.sql"
  } | "$DOCKER" exec -i -u postgres "$PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -d "$ACCOUNT_DB" -f - 2>&1); then
    printf '%s\n' "${output//$password/<hidden>}"
    die "roles.sql failed. .env is unchanged."
  fi
  ok "roles.sql ran in $ACCOUNT_DB, soroi_deploy has a new password"
  cp -p "$file" "$STATE/env-before-roles"
  NEW_VALUE="postgres://soroi_deploy:$password@$host:$port/$database" env_set "$file" IDENTITY_DATABASE_URL
  ok "IDENTITY_DATABASE_URL now uses soroi_deploy (old .env: $STATE/env-before-roles)"
  local members
  members=$(
    pg_env "$(env_get "$file" IDENTITY_DATABASE_URL)"
    psql -X -q -A -t -v ON_ERROR_STOP=1 -c 'select count(*) from auth.members'
  ) || die "soroi_deploy cannot read auth.members through $host:$port."
  ok "soroi_deploy reads auth.members ($members rows) through $host:$port"
  printf '\nroles ok. Next: start.\n'
}

start() {
  step "start Soroi Deploy on Node $NODE_VERSION"
  require_user
  load_node
  load_dokkr_url
  [ "$(journal_count)" = "$JOURNAL_AFTER" ] || die "Run migrate first."
  [ "$(url_part "$(env_get "$NEW/.env" IDENTITY_DATABASE_URL)" user)" = soroi_deploy ] || die "Run roles first."
  [ "$(cat "$NEW/.output/COMMIT")" = "$(git -C "$REPO" rev-parse HEAD)" ] || die "$NEW/.output is not this checkout's build. Run prepare."
  [ -x "$NEW/agent/dist/dokkr-agent" ] || die "The agent binary is missing. Run prepare."
  grep -qF "\"$NEW_DOMAIN\"" "$LOCAL_SITES" || warn "$NEW_DOMAIN is not in $LOCAL_SITES yet: run site now, before the agents restart"
  cd "$NEW"
  # The old process ran from /root/dokkr on Node 22. A reload would keep that cwd and Node.
  act "pm2 delete dokkr" "$PM2" delete dokkr
  act "pm2 start from $NEW on Node $NODE_VERSION" env DOKKR_NODE="$NODE24" "$PM2" start ops/mvp/pm2.config.cjs --only dokkr
  act "pm2 save" "$PM2" save
  [ "$DRY_RUN" = 1 ] && return
  local status cwd interpreter
  IFS=$'\t' read -r status cwd interpreter _ <<<"$(pm2_dokkr)"
  [ "$cwd" = "$NEW" ] || die "pm2 dokkr runs from $cwd."
  [ "$interpreter" = "$NODE24" ] || die "pm2 dokkr runs on $interpreter."
  ok "pm2 dokkr is $status from $NEW on $("$interpreter" --version)"
  local body=""
  for _ in $(seq 1 45); do
    body=$(health_of "http://127.0.0.1:$PORT/api/health")
    [ -n "$body" ] && break
    sleep 2
  done
  [ -n "$body" ] || {
    "$PM2" logs dokkr --lines 60 --nostream >&2 || true
    die "Deploy did not answer in 90 s. Read the log above, then decide: fix or switch-rollback.sh."
  }
  case $body in
    *'"agent":"ok"'*) ok "health $body" ;;
    *) die "health $body: the agent binary is missing, agents cannot update" ;;
  esac
  printf '\nstart ok. Run check until every line is ok (agents need a poll or two).\n'
}

check() {
  step "check"
  require_user
  load_node
  load_dokkr_url
  local status cwd interpreter body
  IFS=$'\t' read -r status cwd interpreter _ <<<"$(pm2_dokkr)"
  if [ "$status" = online ] && [ "$cwd" = "$NEW" ]; then
    ok "pm2 dokkr is online from $NEW on $("$interpreter" --version)"
  else
    fail "pm2 dokkr is \"$status\" from \"$cwd\""
  fi
  for url in "http://127.0.0.1:$PORT/api/health" "https://$NEW_DOMAIN/api/health" "https://$OLD_DOMAIN/api/health"; do
    body=$(health_of "$url")
    case $body in
      *'"status":"ok"'*'"agent":"ok"'*) ok "$url $body" ;;
      *) fail "$url answers \"$body\"" ;;
    esac
  done
  local count
  count=$(journal_count)
  if [ "$count" = "$JOURNAL_AFTER" ]; then ok "journal has $count rows"; else fail "journal has $count rows, expected $JOURNAL_AFTER"; fi
  local name protocol seen
  while IFS=$'\t' read -r name protocol seen; do
    if [ "$protocol" = 8 ]; then
      ok "app server $name: host protocol 8 (last heartbeat $seen)"
    else
      fail "app server $name: host protocol ${protocol:-none} (last heartbeat $seen); Deploy holds its host commands until 8"
    fi
  done < <(dokkr_sql "select coalesce(c.name, s.id::text), s.host_protocol, to_char(s.last_heartbeat_at at time zone 'UTC', 'HH24:MI:SS')
    from app_server s left join cloud_resource c on c.id = s.server_resource_id order by 1")
  if [ -f "$STATE/counts-before.txt" ]; then
    compare_counts "$STATE/counts-before.txt"
  else
    fail "no $STATE/counts-before.txt: dump did not run"
  fi
  local ids missing
  ids=$(dokkr_sql "select string_agg(quote_literal(id::text), ',') from workspace")
  missing=$(account_sql "select count(*) from unnest(array[$ids]::uuid[]) w(id)
    where not exists (select from auth.workspaces a where a.id = w.id)
       or not exists (select from auth.members m where m.workspace_id = w.id and m.role = 'owner')")
  if [ "$missing" = 0 ]; then ok "every Deploy workspace exists in Account with an owner"; else fail "$missing Deploy workspaces have no Account workspace or owner"; fi
  if (
    pg_env "$(env_get "$NEW/.env" IDENTITY_DATABASE_URL)"
    psql -X -q -A -t -v ON_ERROR_STOP=1 -c 'select 1 from auth.members limit 1' >/dev/null
  ); then
    ok "Deploy reads Account as $(url_part "$(env_get "$NEW/.env" IDENTITY_DATABASE_URL)" user)"
  else
    fail "Deploy cannot read Account's database with IDENTITY_DATABASE_URL"
  fi
  local code
  code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$REHVIEKSPRESS_URL" 2>/dev/null || true)
  case $code in
    2?? | 3??) ok "Rehviekspress $REHVIEKSPRESS_URL answers $code" ;;
    *) fail "Rehviekspress $REHVIEKSPRESS_URL answers \"$code\"" ;;
  esac
  if [ "$FAILED" = 1 ]; then
    printf '\ncheck has FAIL lines. Host protocol needs a minute after start; run check again.\n'
    exit 1
  fi
  printf '\ncheck ok. Next: sign in at https://%s (runbook step 9).\n' "$NEW_DOMAIN"
}

[ "${1:-}" = --dry-run ] && {
  DRY_RUN=1
  shift
}
phase=${1:-}
[ -n "$phase" ] || usage
shift
case $phase in
  preflight | prepare | site | stop | dump | migrate | import | roles | start | check) "$phase" "$@" ;;
  *) usage ;;
esac
