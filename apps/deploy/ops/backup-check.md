# Monthly restore check: Soroi Deploy's own database

Do this on the first working day of every month. A backup counts only after a restore from it worked.
Write the result in the operator log (date, backup label, target time, row counts, duration).

Soroi Deploy's database is backed up by pgBackRest (stanza `dokkr`) to Object Storage in the operator project:
a full backup every Sunday, a differential on the other days at 03:15 UTC, and continuous WAL archiving.
The config comes from Soroi Deploy's own renderer (`scripts/ops/own-postgres-config.ts`).

## 1. Look at the backups (on the Soroi Deploy server, 2 minutes)

```sh
sudo -u postgres pgbackrest --stanza=dokkr info
systemctl list-timers 'dokkr-pgbackrest-*'
journalctl -u 'dokkr-pgbackrest@*' --since '-8 days' | tail -50
```

Pass when:

- the newest full backup is at most 7 days old and the newest backup at most 1 day old;
- `wal archive min/max` ends within the last few minutes (archive_timeout pushes a WAL file at least every minute while there are writes);
- no timer run failed.

## 2. Restore onto a throwaway server (30 minutes)

Restore to a new server, never onto the Soroi Deploy server. This also proves that the Soroi Deploy server can be lost.

1. In the Hetzner Console, operator project: create a **CX23**, Ubuntu 24.04, in another location than the Soroi Deploy server, with your SSH key. Name it `dokkr-restore-check`.
2. On it, as root, install Postgres and pgBackRest from PGDG:
   ```sh
   apt-get update && apt-get install -y postgresql-common
   /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
   echo 'create_main_cluster = false' >> /etc/postgresql-common/createcluster.conf
   apt-get install -y postgresql-17 pgbackrest
   ```
3. Copy the repository config from the Soroi Deploy server (it holds the S3 key and the cipher pass, so use scp, never chat or email):
   ```sh
   scp root@dokkr.kaarel.dev:/etc/pgbackrest/pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
   chown postgres:postgres /etc/pgbackrest/pgbackrest.conf && chmod 640 /etc/pgbackrest/pgbackrest.conf
   install -d -o postgres -g postgres /var/log/pgbackrest /var/spool/pgbackrest
   ```
4. Pick a target time 1 to 2 hours ago (UTC), and note what the live database held then (on the Soroi Deploy server):
   ```sh
   sudo -u postgres psql dokkr -c "select count(*) from \"user\" where created_at <= '2026-11-02 08:00:00+00';"
   sudo -u postgres psql dokkr -c "select max(created_at) from audit_event where created_at <= '2026-11-02 08:00:00+00';"
   ```
5. Restore to that time. `--archive-mode=off` is required: without it the copy would push its own WAL into Soroi Deploy's repository.
   ```sh
   install -d -o postgres -g postgres -m 700 /var/lib/postgresql/17/restore
   sudo -u postgres pgbackrest --stanza=dokkr \
     --pg1-path=/var/lib/postgresql/17/restore \
     --type=time --target='2026-11-02 08:00:00+00' --target-action=promote \
     --archive-mode=off restore
   pg_createcluster 17 restore -d /var/lib/postgresql/17/restore   # adopts the restored directory
   echo "shared_preload_libraries = 'pg_stat_statements'" > /etc/postgresql/17/restore/conf.d/90-check.conf
   pg_ctlcluster 17 restore start
   ```
6. Check it:
   ```sh
   sudo -u postgres psql dokkr -c 'select count(*) from "user";'
   sudo -u postgres psql dokkr -c 'select max(created_at) from audit_event;'
   sudo -u postgres psql dokkr -c 'select count(*) from cloud_resource;'
   sudo -u postgres pgbackrest --stanza=dokkr verify
   ```
   Pass when the counts and the newest audit event match step 4, and `verify` reports no errors.
7. Delete the `dokkr-restore-check` server in the Hetzner Console. It holds a full copy of Soroi Deploy's data.

## 3. When a check fails

- Fix the cause the same day. Until it is fixed, take a manual full backup every day:
  `systemctl start dokkr-pgbackrest@full.service`.
- Archiving stuck: `sudo -u postgres pgbackrest --stanza=dokkr check` names the problem. WAL piles up in `/mnt/dokkr-data` while archiving fails, so watch `df -h /mnt/dokkr-data`.
- Lost cipher pass: the repository cannot be read. Restore it from the password manager into `/etc/dokkr/backup-cipher-pass` and rerun `ops/server-setup.sh`. If it is gone, start a new repository (new bucket path) and take a full backup at once.
