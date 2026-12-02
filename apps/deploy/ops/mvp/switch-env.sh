# Settings and helpers for switch.sh and switch-rollback.sh. They source this file.
# The SWITCH_* variables exist only to dry-run the scripts against a stub tree. Leave them unset
# on the server, except SWITCH_OWNER_EMAIL (see switch.sh import).
# shellcheck shell=bash

BASE=${SWITCH_BASE:-/root}
REPO="$BASE/soroi"
NEW="$REPO/apps/deploy"
OLD="$BASE/dokkr"
# Dumps, counts, .env copies and the recorded old Node path. Root only.
STATE="$BASE/soroi-switch"
LOCAL_SITES="${SWITCH_ETC:-/etc/dokkr}/local-sites.json"
NVM_DIR="$BASE/.nvm"
RUN_AS=${SWITCH_USER:-root}
DOCKER=${SWITCH_DOCKER:-docker}
PG_CONTAINER=dokkr-postgres
ACCOUNT_DB=${SWITCH_ACCOUNT_DB:-account}

NODE_VERSION=24.22.3
PORT=3009
NEW_DOMAIN=deploy.soroi.dev
OLD_DOMAIN=dokkr.kaarel.dev
REHVIEKSPRESS_URL=https://rehviekspress.ee
MIN_FREE_MB=800

# Check these on the day against main: production's journal rows, and the migrations that main
# adds on top of them. migrate refuses any other list.
JOURNAL_BEFORE=34
NEW_MIGRATIONS=(0033_soroi_identity 0034_oauth_server 0035_ci_deploy_token 0036_offsite_data_copy 0037_app_database_access)
JOURNAL_AFTER=$((JOURNAL_BEFORE + ${#NEW_MIGRATIONS[@]}))
# The tables these migrations create. They are not in the dump, so a rollback drops them first.
NEW_TABLES=(oauth_authorization oauth_token oauth_client ci_deploy_token offsite_data_copy app_database_access)

DRY_RUN=0
FAILED=0
NODE24=""
PM2=""

ok() { printf 'ok    %s\n' "$*"; }
warn() { printf 'warn  %s\n' "$*"; }
fail() {
  printf 'FAIL  %s\n' "$*"
  FAILED=1
}
die() {
  printf 'STOP  %s\n' "$*" >&2
  exit 1
}
step() { printf '\n== %s\n' "$*"; }
# Runs a command that changes something. A dry run only prints it. Never pass a secret here.
act() {
  local what=$1
  shift
  if [ "$DRY_RUN" = 1 ]; then
    printf 'would %s: %s\n' "$what" "$*"
  else
    printf 'run   %s\n' "$what"
    "$@"
  fi
}

require_user() {
  [ "$(id -un)" = "$RUN_AS" ] || die "Run this as $RUN_AS."
}

# Puts Node 24 first on PATH for node, corepack and pm2. nvm.sh does not run under set -u.
load_node() {
  set +eu
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" >/dev/null 2>&1
  NODE24=$(nvm which "$NODE_VERSION" 2>/dev/null)
  set -eu
  [ -n "$NODE24" ] && [ -x "$NODE24" ] || die "Node $NODE_VERSION is not installed in nvm (nvm install $NODE_VERSION)."
  PATH="$(dirname "$NODE24"):$BASE/.bun/bin:$PATH"
  export PATH CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
  PM2=${SWITCH_PM2:-$(command -v pm2 || true)}
  [ -n "$PM2" ] || die "pm2 is not on PATH."
}

# Prints one value of a dotenv file. Only for variables, never for output.
env_get() {
  KEY=$2 "$NODE24" -e '
    const fs = require("node:fs");
    let value = "";
    for (const line of fs.readFileSync(process.argv[1], "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m || m[1] !== process.env.KEY) continue;
      let raw = m[2].trim();
      if (raw.length > 1 && (raw[0] === "\"" || raw[0] === "'\''") && raw.at(-1) === raw[0]) raw = raw.slice(1, -1);
      else raw = raw.replace(/\s+#.*$/, "");
      value = raw;
    }
    process.stdout.write(value);
  ' "$1"
}

# Sets or adds KEY in a dotenv file. The value comes in NEW_VALUE, so it never shows in ps.
env_set() {
  KEY=$2 "$NODE24" -e '
    const fs = require("node:fs");
    const file = process.argv[1];
    const line = `${process.env.KEY}=${process.env.NEW_VALUE}`;
    const pattern = new RegExp(`^\\s*(?:export\\s+)?${process.env.KEY}\\s*=`);
    const lines = fs.readFileSync(file, "utf8").replace(/\n$/, "").split("\n");
    let found = false;
    const next = lines.map((l) => (pattern.test(l) ? ((found = true), line) : l));
    if (!found) next.push(line);
    fs.writeFileSync(`${file}.tmp`, `${next.join("\n")}\n`, { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  ' "$1"
}

# Prints one field of a postgres:// URL: user, host, port or database. Never the password.
url_part() {
  URL=$1 PART=$2 "$NODE24" -e '
    const u = new URL(process.env.URL);
    const parts = { user: decodeURIComponent(u.username), host: u.hostname, port: u.port || "5432",
      database: decodeURIComponent(u.pathname.slice(1)) };
    process.stdout.write(parts[process.env.PART]);'
}

# Exports PG* variables from a postgres:// URL, so no password reaches a command line.
pg_env() {
  local key value
  while IFS='=' read -r -d '' key value; do
    export "$key=$value"
  done < <(URL=$1 "$NODE24" -e '
    const u = new URL(process.env.URL);
    const out = { PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username),
      PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)) };
    const ssl = u.searchParams.get("sslmode");
    if (ssl) out.PGSSLMODE = ssl;
    for (const [k, v] of Object.entries(out)) process.stdout.write(`${k}=${v}\0`);')
}

DOKKR_URL=""
# Old and new Dokkr use the same database. Its URL comes from the new .env; preflight checks
# that the old .env has the same one.
load_dokkr_url() {
  [ -f "$NEW/.env" ] || die "$NEW/.env is missing."
  DOKKR_URL=$(env_get "$NEW/.env" POSTGRES_URL)
  [ -n "$DOKKR_URL" ] || die "POSTGRES_URL is missing in $NEW/.env."
}

# Runs SQL in Dokkr's database. Unaligned, tab-separated rows.
dokkr_sql() {
  (
    pg_env "$DOKKR_URL"
    psql -X -q -A -t -F $'\t' -v ON_ERROR_STOP=1 -c "$1"
  )
}

# Runs SQL in Account's database as the container's superuser.
account_sql() {
  "$DOCKER" exec -i -u postgres "$PG_CONTAINER" psql -X -q -A -t -F $'\t' -v ON_ERROR_STOP=1 -d "$ACCOUNT_DB" -c "$1"
}

# Prints "status<TAB>cwd<TAB>interpreter<TAB>pid" of the pm2 process dokkr, "absent" or "several".
pm2_dokkr() {
  "$PM2" jlist 2>/dev/null | "$NODE24" -e '
    const text = require("node:fs").readFileSync(0, "utf8");
    const list = JSON.parse(text.slice(text.indexOf("[")));
    const found = list.filter((p) => p.name === "dokkr");
    if (found.length === 0) console.log("absent");
    else if (found.length > 1) console.log("several");
    else {
      const e = found[0].pm2_env;
      console.log([e.status, e.pm_cwd, e.exec_interpreter, found[0].pid].join("\t"));
    }'
}

journal_count() {
  dokkr_sql 'select count(*) from drizzle.__drizzle_migrations'
}

# The journal entries drizzle-kit would apply: those dated after the newest applied row.
pending_migrations() {
  local newest
  newest=$(dokkr_sql 'select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations')
  NEWEST=$newest "$NODE24" -e '
    const j = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    const newest = Number(process.env.NEWEST);
    console.log(j.entries.filter((e) => e.when > newest).map((e) => e.tag).join(" "));
  ' "$NEW/drizzle/meta/_journal.json"
}

# Counts that must not change across the switch. These tables exist in the old and the new schema.
COUNTS_SQL="
select 'workspaces', count(*) from workspace
union all select 'apps', count(*) from app
union all select 'apps_not_deleted', count(*) from app where deleted_at is null
union all select 'app_servers', count(*) from app_server
union all select 'cloud_resources', count(*) from cloud_resource
union all select 'app_domains', count(*) from app_domain
union all select 'deployments', count(*) from deployment
union all select 'plans', count(*) from operation_plan
union all select 'plans_approved', count(*) from operation_plan where status = 'approved'
union all select 'plans_rejected', count(*) from operation_plan where status = 'rejected'
union all select 'mcp_grants', count(*) from mcp_grant
union all select 'app_databases', count(*) from app_database"

# Compares the counts now with the file the dump phase wrote.
compare_counts() {
  local before=$1 now line key count
  now=$(dokkr_sql "$COUNTS_SQL")
  while IFS=$'\t' read -r key count; do
    line=$(grep -P "^$key\t" "$before" || true)
    if [ -z "$line" ]; then
      warn "$key: $count now, no count before"
    elif [ "${line#*$'\t'}" = "$count" ]; then
      ok "$key: $count, same as before"
    else
      fail "$key: $count now, ${line#*$'\t'} before"
    fi
  done <<<"$now"
}

# Prints the JSON body of a health URL, or nothing.
health_of() {
  curl -fsS --max-time 5 "$1" 2>/dev/null || true
}
