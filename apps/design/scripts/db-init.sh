#!/usr/bin/env bash
# Makes Kata's own Postgres cluster in <repo>/.pgdata on port 5443, with the databases kata and kata_test.
set -euo pipefail
dir="$(git rev-parse --path-format=absolute --git-common-dir)/../.pgdata"
if [ ! -d "$dir" ]; then
  initdb -D "$dir" -U kata --auth=trust >/dev/null
  echo "port = 5443" >> "$dir/postgresql.conf"
  echo "unix_socket_directories = '$dir'" >> "$dir/postgresql.conf"
fi
pg_ctl -D "$dir" -l "$dir/server.log" -w status >/dev/null || pg_ctl -D "$dir" -l "$dir/server.log" -w start
for name in kata kata_test; do
  psql -h localhost -p 5443 -U kata -d postgres -tc "select 1 from pg_database where datname = '$name'" | grep -q 1 \
    || psql -h localhost -p 5443 -U kata -d postgres -c "create database $name" >/dev/null
done
echo "Postgres runs on port 5443."
