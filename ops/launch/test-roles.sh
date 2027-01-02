#!/usr/bin/env bash
# Builds the apps like their Dockerfiles, then runs them on a throwaway local
# database with the roles of roles.sql. Needs local Postgres with trust login, Node 24 and bun.
# It drops the database and the roles at the end.
set -euo pipefail
cd "$(dirname "$0")/../.."
src=$PWD
work=$(mktemp -d)
db=soroi_launch_test
own=soroi_launch_own
gitdb=soroi_launch_git
roles="soroi_notes soroi_issues soroi_translate soroi_design soroi_secrets soroi_posts soroi_calendar soroi_docs soroi_files soroi_pdf soroi_sheets soroi_photos soroi_split soroi_map soroi_time soroi_chat soroi_ads soroi_support soroi_mail soroi_send soroi_apis soroi_meet soroi_analytics soroi_monitor soroi_git soroi_deploy soroi_owner_test soroi_stranger_test"
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  sleep 1
  dropdb --if-exists --force "$db"
  dropdb --if-exists --force "$own"
  dropdb --if-exists --force "$gitdb"
  for role in $roles; do dropuser --if-exists "$role"; done
  rm -rf "$work"
}
trap cleanup EXIT

for role in $roles; do
  if [ -n "$(psql -d postgres -qAtc "select 1 from pg_roles where rolname = '$role'")" ]; then
    trap - EXIT
    echo "Role $role exists already in the local Postgres. Remove it first." >&2
    exit 1
  fi
done

echo "Building in $work"
tar -C "$src" --exclude=.git --exclude=.claude --exclude=node_modules --exclude=.output --exclude=dist \
  --exclude=target --exclude='.env*' --exclude=.data --exclude=.pgdata --exclude=.nitro --exclude=.tanstack \
  -cf - packages apps/{account,notes,issues,site,translate,design,secrets,posts,calendar,docs,files,pdf,sheets,photos,split,map,time,chat,ads,support,mail,send,apis,meet,analytics,monitor,git} | tar -C "$work" -xf -
export CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 VITE_APP_ENV=production VITE_SOROI_DOMAIN=soroi.dev
(cd "$work/packages/auth" && bun install --frozen-lockfile >/dev/null && bun run --filter @soroi/auth build >/dev/null)
for p in suite ui; do (cd "$work/packages/$p" && pnpm install --frozen-lockfile --prefer-offline >/dev/null); done
for app in account notes issues site translate design secrets posts calendar docs files pdf sheets photos split map time chat ads support mail send apis meet analytics monitor; do
  (
    cd "$work/apps/$app"
    pnpm install --frozen-lockfile --prefer-offline >/dev/null
    case $app in
      translate) pnpm cli:build >/dev/null 2>&1 && pnpm overlay:build >/dev/null 2>&1 ;;
      monitor) pnpm sdk:build >/dev/null 2>&1 ;;
    esac
    pnpm exec vite build >"$work/$app.log" 2>&1 || { tail -20 "$work/$app.log"; exit 1; }
    if [ -f scripts/release.ts ]; then
      pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native \
        --outfile=.output/release.cjs --log-level=warning
    fi
    if [ "$app" = analytics ]; then
      pnpm exec esbuild scripts/migrate.mjs --bundle --platform=node --format=esm --external:pg-native \
        --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" \
        --outfile=.output/release.mjs --log-level=warning
    fi
    mkdir -p "$work/run/$app"
    cp -r .output "$work/run/$app/"
    if [ -d drizzle ]; then cp -r drizzle "$work/run/$app/"; fi
    if [ -d drizzle-status ]; then cp -r drizzle-status "$work/run/$app/"; fi
    echo "built $app"
  )
done
# Git's image runs the web app as one Bun binary (inside gitd). It runs here without gitd.
(
  cd "$work/apps/git"
  pnpm install --frozen-lockfile --prefer-offline --filter plaingit-web >/dev/null
  pnpm --filter plaingit-web build >"$work/git.log" 2>&1 || { tail -20 "$work/git.log"; exit 1; }
  mkdir -p "$work/run/git"
  cp apps/web/dist/plaingit-web "$work/run/git/"
  echo "built git"
)
# The images hold only .output and drizzle, so the sources must not be needed to run.
rm -rf "$work/apps" "$work/packages"

createuser soroi_owner_test
createdb -O soroi_owner_test "$db"
createdb -O soroi_owner_test "$own"
createdb -O soroi_owner_test "$gitdb"
psql -d "$db" -qc "revoke all on database $db from public"
secret=launch-test-secret-that-is-at-least-32-chars
start() { # app port role url-variable [more env]
  (
    cd "$work/run/$1"
    env "${@:5}" NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT="$2" AUTH_SECRET=$secret \
      BASE_URL="https://$1.soroi.dev" SOROI_DOMAIN=soroi.dev "$4=postgres://$3@localhost:5432/$db" \
      node .output/server/index.mjs >"$work/$1.run.log" 2>&1 &
    echo $! >"$work/$1.pid"
  )
  up "$1" "$2" /api/health
}
up() { # app port health-path
  pids+=("$(cat "$work/$1.pid")")
  for _ in $(seq 1 30); do
    curl -fs "http://127.0.0.1:$2$3" >/dev/null && return
    sleep 0.5
  done
  echo "$1 did not start" >&2
  tail -20 "$work/$1.run.log" >&2
  exit 1
}
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; failed=1; fi
}
failed=0
code() { curl -s -o /dev/null -w '%{http_code}' -H "cookie: ${2:-}" "$1"; }

(cd "$work/run/account" && env APP_ENV=production NODE_ENV=production BASE_URL=https://account.soroi.dev AUTH_SECRET=$secret \
  DATABASE_URL=postgres://soroi_owner_test@localhost:5432/$db node .output/release.cjs)
start account 4175 soroi_owner_test DATABASE_URL
check "account made the auth tables" 1 "$(psql -d $db -qAtc "select count(*) from information_schema.tables where table_schema='auth' and table_name='sessions'")"
psql -d "$db" -q -v notes_password=n -v issues_password=i -f ops/launch/roles.sql
# A second run with only the new passwords, like on the live database.
psql -d "$db" -q -v translate_password=t -v design_password=d -v secrets_password=s -v analytics_password=a \
  -v monitor_password=e -v git_password=g -v deploy_password=y -v posts_password=p -v docs_password=o -v files_password=r -v pdf_password=q -v sheets_password=s \
  -v photos_password=f -v calendar_password=c -v split_password=l -v map_password=m -v time_password=t -v chat_password=h -v support_password=u -v mail_password=i -v send_password=w -v apis_password=x -f ops/launch/roles.sql
# Account's release grants the app roles their rights, so it runs again now that they exist.
(cd "$work/run/account" && env APP_ENV=production NODE_ENV=production BASE_URL=https://account.soroi.dev AUTH_SECRET=$secret \
  DATABASE_URL=postgres://soroi_owner_test@localhost:5432/$db node .output/release.cjs)
# A role that Deploy let in but that is no Soroi app gets nothing from Account.
createuser soroi_stranger_test
psql -d "$db" -qc "grant connect on database $db to soroi_stranger_test"

# Notes' release grants Calendar's rights on notes.page.
(cd "$work/run/notes" && POSTGRES_URL=postgres://soroi_notes@localhost:5432/$db node .output/release.cjs)
(cd "$work/run/calendar" && POSTGRES_URL=postgres://soroi_calendar@localhost:5432/$db node .output/release.cjs)
(cd "$work/run/issues" && DATABASE_URL=postgres://soroi_issues@localhost:5432/$db node .output/release.cjs)
for app in translate design secrets posts files pdf docs sheets photos split map time chat ads support mail send apis monitor; do
  (cd "$work/run/$app" && POSTGRES_URL=postgres://soroi_$app@localhost:5432/$db node .output/release.cjs)
done
(cd "$work/run/analytics" && DATABASE_URL=postgres://soroi_owner_test@localhost:5432/$own node .output/release.mjs)
start notes 4170 soroi_notes POSTGRES_URL
start issues 4117 soroi_issues DATABASE_URL
start translate 4155 soroi_translate POSTGRES_URL
start design 4195 soroi_design POSTGRES_URL
start secrets 4186 soroi_secrets POSTGRES_URL
start posts 4130 soroi_posts POSTGRES_URL
start calendar 4131 soroi_calendar POSTGRES_URL
start docs 4145 soroi_docs POSTGRES_URL
start files 4225 soroi_files POSTGRES_URL FILES_DIR="$work/run/files/data/files"
start pdf 4245 soroi_pdf POSTGRES_URL PDF_DIR="$work/run/pdf/data/pdf"
start sheets 4132 soroi_sheets POSTGRES_URL
start photos 4140 soroi_photos POSTGRES_URL MEDIA_DIR="$work/run/photos/data/media"
start split 4161 soroi_split POSTGRES_URL
start map 4176 soroi_map POSTGRES_URL TRAFFIC_FEEDS=off
start time 4133 soroi_time POSTGRES_URL
start chat 4205 soroi_chat POSTGRES_URL FILES_DIR="$work/run/chat/data/files"
start ads 4215 soroi_ads POSTGRES_URL
start support 4220 soroi_support POSTGRES_URL
start mail 4285 soroi_mail POSTGRES_URL FILES_DIR="$work/run/mail/data/files"
start send 4255 soroi_send POSTGRES_URL
start apis 4265 soroi_apis POSTGRES_URL
start meet 4135 soroi_meet POSTGRES_URL LIVEKIT_URL=ws://127.0.0.1:7880 LIVEKIT_API_KEY=devkey \
  LIVEKIT_API_SECRET=secret-for-local-dev-only-0123456789
start analytics 4114 soroi_analytics IDENTITY_DATABASE_URL BASE_URL=https://analytics.soroi.dev \
  DATABASE_URL=postgres://soroi_owner_test@localhost:5432/$own
start monitor 4160 soroi_monitor POSTGRES_URL DATABASE_PATH="$work/run/monitor/data/errors.db"
# Dokkr sets PG* for Git's own database. The auth client must still use SOROI_AUTH_DATABASE_URL.
(
  cd "$work/run/git"
  mkdir -p data
  env NODE_ENV=production PORT=4105 HOST=127.0.0.1 PLAINGIT_DATA=data PLAINGIT_URL=https://git.soroi.dev \
    PLAINGIT_DATABASE_URL="postgres://soroi_owner_test@localhost:5432/$gitdb" PGHOST=localhost PGPORT=5432 \
    PGUSER=soroi_owner_test PGDATABASE="$gitdb" SOROI_AUTH_DATABASE_URL="postgres://soroi_git@localhost:5432/$db" \
    SOROI_AUTH_SECRET=$secret SOROI_DOMAIN=soroi.dev ./plaingit-web >"$work/git.run.log" 2>&1 &
  echo $! >"$work/git.pid"
)
up git 4105 /health

# A signed-in person with one workspace. The cookie holds the token, the table its SHA-256.
token=launch-test-token-0123456789012345678901234567
hash=$(printf %s "$token" | openssl dgst -sha256 -binary | basenc --base64url | tr -d =)
hex=$(printf %s "$token" | sha256sum | cut -d' ' -f1)
psql -d "$db" -qv ON_ERROR_STOP=1 <<SQL
with u as (insert into auth.users (email, name, password_hash, email_verified_at) values ('mari@example.test','Mari','x',now()) returning id),
w as (insert into auth.workspaces (name) values ('Acme') returning id),
m as (insert into auth.members (workspace_id, user_id, role) select w.id, u.id, 'owner' from u, w)
insert into auth.sessions (id, user_id, method, workspace_id, expires_at, last_seen_at)
select x.id, u.id, 'password', w.id, now() + interval '10 days', now() - interval '1 hour' from u, w, (values ('$hash'), ('$hex')) x(id);
SQL
for name in __Secure-soroi soroi __Secure-soroi_session soroi_session; do jar="${jar:-}$name=$token; "; done
check "account home signed in" 200 "$(code http://127.0.0.1:4175/ "$jar")"
check "account people page" 200 "$(code http://127.0.0.1:4175/people "$jar")"
for app in notes:4170 issues:4117 translate:4155 design:4195 secrets:4186 posts:4130 calendar:4131 docs:4145 files:4225 pdf:4245 sheets:4132 photos:4140 split:4161 time:4133 chat:4205 ads:4215 support:4220 mail:4285 send:4255 apis:4265 analytics:4114 monitor:4160 git:4105; do
  name=${app%%:*}
  check "$name signed out shows its landing page" 200 "$(curl -s -o "$work/$name.landing.html" -w '%{http_code}' "http://127.0.0.1:${app##*:}/")"
  host=$name; [ "$name" = ads ] && host=campaigns
  check "$name landing is canonical" yes "$(grep -q "rel=\"canonical\" href=\"https://$host.soroi.dev/\"" "$work/$name.landing.html" && echo yes || echo no)"
done
# Map is public: no landing page, the map itself for everyone.
check "map signed out shows the map" 200 "$(code http://127.0.0.1:4176/)"
check "map signed in" 200 "$(code http://127.0.0.1:4176/ "$jar")"
check "notes signed out page redirects" 307 "$(code http://127.0.0.1:4170/p/00000000-0000-4000-8000-000000000000)"
check "notes signed in" 200 "$(curl -sL -o "$work/notes.html" -w '%{http_code}' -H "cookie: $jar" http://127.0.0.1:4170/)"
check "issues signed in" 200 "$(curl -sL -o "$work/issues.html" -w '%{http_code}' -H "cookie: $jar" http://127.0.0.1:4117/)"
check "notes shows the workspace" yes "$(grep -q Acme "$work/notes.html" && echo yes || echo no)"
check "issues shows the workspace" yes "$(grep -q Acme "$work/issues.html" && echo yes || echo no)"
for app in translate:4155 design:4195 secrets:4186 posts:4130 calendar:4131 docs:4145 files:4225 pdf:4245 sheets:4132 photos:4140 split:4161 time:4133 chat:4205 ads:4215 support:4220 mail:4285 send:4255 apis:4265 analytics:4114 monitor:4160 git:4105; do
  name=${app%%:*}
  check "$name signed in" 200 "$(curl -sL -o "$work/$name.html" -w '%{http_code}' -H "cookie: $jar" "http://127.0.0.1:${app##*:}/")"
  check "$name shows the workspace" yes "$(grep -q Acme "$work/$name.html" && echo yes || echo no)"
done
check "secrets people page" 200 "$(code http://127.0.0.1:4186/people "$jar")"
check "session renewed by an app" yes "$(psql -d $db -qAtc "select case when bool_or(expires_at > now() + interval '300 days') then 'yes' else 'no' end from auth.sessions")"

allowed() { # name role sql
  if psql "postgres://$2@localhost:5432/$db" -qAtc "begin; $3; rollback" >/dev/null 2>&1; then echo "ok   $1 works"; else echo "FAIL $1 is refused"; failed=1; fi
}
allowed "notes switching the workspace" soroi_notes "update auth.sessions set workspace_id = null where id = '$hash'"
allowed "issues signing out" soroi_issues "delete from auth.sessions where id = '$hash'"
# Deploy is not built here. Its role only reads people and renews sessions (docs/plans/deploy-central-login.md).
allowed "deploy reading people and roles" soroi_deploy "select u.email, m.role from auth.users u join auth.members m on m.user_id = u.id"
allowed "calendar reading dated Notes pages" soroi_calendar "select id, workspace_id, title, plan from notes.page"
allowed "calendar changing a page's date" soroi_calendar "update notes.page set plan = null, updated_at = now(), updated_by = gen_random_uuid() where id = gen_random_uuid() and workspace_id = gen_random_uuid()"
allowed "calendar adding a task page" soroi_calendar "insert into notes.page (id, workspace_id, title, doc, plan, created_by, updated_by) select gen_random_uuid(), gen_random_uuid(), 'x', '{}', null, gen_random_uuid(), gen_random_uuid() where false"
allowed "files reading document titles" soroi_files "select id, workspace_id, title, updated_at from docs.document"
allowed "files reading sheet titles" soroi_files "select id, workspace_id, title, updated_at from sheets.workbook"
allowed "deploy renewing a session" soroi_deploy "update auth.sessions set expires_at = expires_at, last_seen_at = now() where id = '$hash'"

denied() { # name role sql
  if psql "postgres://$2@localhost:5432/$db" -qAtc "$3" >/dev/null 2>&1; then echo "FAIL $1 is allowed"; failed=1; else echo "ok   $1 is refused"; fi
}
denied "notes reading password hashes" soroi_notes "select password_hash from auth.users"
denied "notes reading every user column" soroi_notes "select * from auth.users"
denied "notes making a session" soroi_notes "insert into auth.sessions (id, user_id, method, expires_at) select 'x', id, 'password', now() from auth.users"
denied "notes moving a session to another person" soroi_notes "update auth.sessions set user_id = user_id"
denied "notes confirming a session again" soroi_notes "update auth.sessions set reauth_at = now()"
denied "notes joining a workspace" soroi_notes "insert into auth.members select * from auth.members"
denied "notes reading second factors" soroi_notes "select * from auth.two_factor"
denied "notes reading issues" soroi_notes "select * from issues.issue"
denied "issues reading notes" soroi_issues "select * from notes.page"
denied "issues dropping notes" soroi_issues "drop schema notes cascade"
denied "issues reading the notes journal" soroi_issues "select * from drizzle.__notes_migrations"
denied "notes changing a user" soroi_notes "update auth.users set name = 'x'"
denied "design reading secrets" soroi_design "select * from secrets.secret"
denied "posts reading secrets" soroi_posts "select * from secrets.secret"
denied "design reading posts" soroi_design "select * from posts.post"
denied "secrets changing a role" soroi_secrets "update auth.members set role = 'owner'"
denied "secrets reading invites" soroi_secrets "select * from auth.invites"
denied "monitor reading notes" soroi_monitor "select * from notes.page"
denied "git reading password hashes" soroi_git "select password_hash from auth.users"
denied "deploy reading password hashes" soroi_deploy "select password_hash from auth.users"
denied "deploy making a workspace" soroi_deploy "insert into auth.workspaces (name) values ('x')"
denied "deploy reading api tokens" soroi_deploy "select * from auth.api_tokens"
denied "analytics reading notes" soroi_analytics "select * from notes.page"
denied "calendar reading a page's text" soroi_calendar "select text from notes.page"
denied "calendar renaming a page" soroi_calendar "update notes.page set title = 'x'"
denied "calendar adding a page with text" soroi_calendar "insert into notes.page (workspace_id, title, doc, text, created_by, updated_by) select gen_random_uuid(), 'x', '{}', 'x', gen_random_uuid(), gen_random_uuid() where false"
denied "calendar reading secrets" soroi_calendar "select * from secrets.secret"
denied "notes reading calendars" soroi_notes "select * from calendar.event"
denied "docs reading pages" soroi_docs "select * from notes.page"
denied "notes reading documents" soroi_notes "select * from docs.document"
denied "files reading document text" soroi_files "select text from docs.document"
denied "files changing a document" soroi_files "update docs.document set title = 'x'"
denied "files reading cells" soroi_files "select * from sheets.cell"
denied "docs reading files" soroi_docs "select * from files.node"
denied "pdf reading files" soroi_pdf "select * from files.node"
denied "files reading pdfs" soroi_files "select * from pdf.file"
denied "sheets reading notes" soroi_sheets "select * from notes.page"
denied "calendar reading sheets" soroi_calendar "select * from sheets.cell"
denied "photos reading pages" soroi_photos "select * from notes.page"
denied "notes reading photos" soroi_notes "select * from photos.media"
denied "photos reading password hashes" soroi_photos "select password_hash from auth.users"
denied "split reading notes" soroi_split "select * from notes.page"
denied "sheets reading split" soroi_sheets "select * from split.entry"
denied "split reading password hashes" soroi_split "select password_hash from auth.users"
denied "map reading notes" soroi_map "select * from notes.page"
denied "notes reading saved map places" soroi_notes "select * from map.saved_place"
denied "map reading password hashes" soroi_map "select password_hash from auth.users"
denied "a role outside the suite reading people" soroi_stranger_test "select email from auth.users"
denied "a role outside the suite reading sessions" soroi_stranger_test "select * from auth.sessions"
denied "time reading notes" soroi_time "select * from notes.page"
denied "sheets reading time" soroi_sheets "select * from time.entry"
denied "chat reading notes" soroi_chat "select * from notes.page"
denied "time reading chat" soroi_time "select * from chat.message"
denied "chat reading password hashes" soroi_chat "select password_hash from auth.users"
denied "support reading chat" soroi_support "select * from chat.message"
denied "chat reading support" soroi_chat "select * from support.message"
denied "support reading mail" soroi_support "select * from mail.message"
denied "notes reading mail" soroi_notes "select * from mail.mailbox"
denied "mail reading notes" soroi_mail "select * from notes.page"
denied "ads reading notes" soroi_ads "select * from notes.page"
denied "ads reading post designs" soroi_ads "select * from posts.design"
denied "posts reading ads" soroi_posts "select * from ads.ad_account"
denied "send reading API projects" soroi_send "select * from apis.project"
denied "send reading support" soroi_send "select * from support.message"
denied "support reading API keys of send" soroi_support "select * from send.api_key"
denied "notes opening another database" soroi_notes "create database x"
if grep -iE "permission denied|error:" "$work"/*.run.log | grep -v "^$" | head -5; then failed=1; fi
if [ "$failed" != 0 ]; then
  tail -n 30 "$work"/*.run.log >&2
  echo "Some checks failed." >&2
  exit 1
fi
echo "All checks passed."
