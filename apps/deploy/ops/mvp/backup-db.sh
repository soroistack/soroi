#!/usr/bin/env bash
# Daily dump of Dokkr's own database (apps, settings, encrypted env values). App data is not in it: app
# databases back up to the Storage Box by themselves. Keeps 14 days. Cron (as root):
#   15 3 * * * bash /root/dokkr/ops/mvp/backup-db.sh >> /var/log/dokkr-backup.log 2>&1
# The dumps are useless without ENCRYPTION_KEYS from .env: keep a copy of it in your password manager.
set -euo pipefail
cd "$(dirname "$0")/../.."

dir="${DOKKR_BACKUP_DIR:-/root/dokkr-backups}"
mkdir -p "$dir"
chmod 700 "$dir"
url="$(grep -E '^POSTGRES_URL=' .env | cut -d= -f2-)"
file="$dir/dokkr-$(date -u +%Y-%m-%dT%H%M).dump"
pg_dump --format=custom --no-owner --file="$file" "$url"
chmod 600 "$file"
find "$dir" -name 'dokkr-*.dump' -mtime +14 -delete
echo "$(date -u +%FT%TZ) dumped $(du -h "$file" | cut -f1) to $file"
