#!/bin/sh
# Runs once, when the Postgres volume is new. Makes Account's database "soroi", the app roles
# (ops/launch/roles.sql, the same rights as on soroi.dev) and the database of Analytics.
# Every app role logs in with SOROI_DB_PASSWORD.
set -eu

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -v pw="$SOROI_DB_PASSWORD" <<'SQL'
create role soroi_account login password :'pw';
create database soroi owner soroi_account;
revoke connect on database soroi from public;
SQL

set --
for app in notes issues translate design secrets posts calendar docs files pdf sheets photos split map time chat ads support mail send apis meet analytics monitor git deploy; do
  set -- "$@" -v "${app}_password=$SOROI_DB_PASSWORD"
done
psql -U "$POSTGRES_USER" -d soroi "$@" -f /soroi/roles.sql

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres <<'SQL'
create database analytics owner soroi_analytics;
revoke connect on database analytics from public;
SQL
