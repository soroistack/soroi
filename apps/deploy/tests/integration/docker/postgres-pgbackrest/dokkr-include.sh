#!/bin/sh
# The documented form is: include_if_exists 'filename'
echo "include_if_exists '/etc/dokkr/dokkr.conf'" >> "$PGDATA/postgresql.conf"
