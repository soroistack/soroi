#!/bin/sh
# The documented form is: include_if_exists 'filename'
echo "include_if_exists '/etc/orbit/orbit.conf'" >> "$PGDATA/postgresql.conf"
