#!/usr/bin/env bash
# Bootstraps the Orbit production server: Ubuntu 24.04 LTS on a Hetzner Cloud server (x86) with one
# attached Volume. Run as root. Safe to run again: every step checks what is already there.
#
#   scp ops/server-setup.sh root@<server>:/root/ && ssh root@<server> 'bash /root/server-setup.sh'
#
# Settings come from the environment or /root/orbit-setup.env (sourced if present):
#   ORBIT_REPO            git URL of the Orbit repository (SSH form for a private repo)
#   ORBIT_VOLUME_ID       Hetzner Volume ID for the database (default: the only attached Volume)
#   DEPLOY_PUBKEY         public key of the GitHub Actions deploy key (secrets.SSH_KEY)
#   ORBIT_BACKUP_S3_REGION, ORBIT_BACKUP_S3_BUCKET, ORBIT_BACKUP_S3_ACCESS_KEY, ORBIT_BACKUP_S3_SECRET_KEY
#                         Object Storage for Orbit's own pgBackRest repository. Without them, backups stay off.
# See docs/deploy.md for the order of steps.
set -euo pipefail

[ -f /root/orbit-setup.env ] && . /root/orbit-setup.env

ORBIT_USER=orbit
ORBIT_HOME=/home/$ORBIT_USER
ORBIT_DIR=$ORBIT_HOME/orbit
DATA_MOUNT=/mnt/orbit-data
PG_VERSION=17
PG_DATA=$DATA_MOUNT/postgresql/$PG_VERSION/main
NODE_VERSION=22.23.4
PNPM_VERSION=10.19.0
BUN_VERSION=1.4.4
SECRETS_DIR=/etc/orbit
STANZA=orbit

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*" >&2; }

[ "$(id -u)" -eq 0 ] || { echo "Run as root." >&2; exit 1; }
. /etc/os-release
[ "$VERSION_ID" = "24.04" ] || warn "Tested on Ubuntu 24.04, this is $PRETTY_NAME."
[ "$(uname -m)" = "x86_64" ] || warn "The agent is built for x86_64. Use a CX/CCX server, not CAX."
export DEBIAN_FRONTEND=noninteractive

# Runs a command as the orbit user with Node, pnpm, pm2 and Bun on PATH.
as_orbit() {
  sudo -u "$ORBIT_USER" -H bash -c '
    set -eo pipefail
    export PATH="$HOME/.local/share/fnm:$HOME/.bun/bin:$PATH" COREPACK_ENABLE_DOWNLOAD_PROMPT=0
    if command -v fnm >/dev/null; then eval "$(fnm env --shell bash)"; fi
    cd "$HOME"
    eval "$1"' bash "$1"
}

# Makes a random secret once and keeps it in /etc/orbit. Prints it.
secret() {
  local file=$SECRETS_DIR/$1
  if [ ! -s "$file" ]; then
    (umask 077 && openssl rand -hex 32 >"$file")
  fi
  cat "$file"
}

log "Packages"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl gnupg git unzip jq ufw fail2ban python3-systemd \
  unattended-upgrades apt-listchanges debian-keyring debian-archive-keyring apt-transport-https
timedatectl set-timezone UTC
install -d -m 0750 "$SECRETS_DIR"

log "Swap (builds need about 3 GB)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

log "Firewall: SSH, HTTP, HTTPS only"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

log "fail2ban for SSH"
cat >/etc/fail2ban/jail.d/orbit.local <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban

log "Unattended security upgrades"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
# No automatic reboot: a reboot is a short outage. Reboot by hand when /var/run/reboot-required exists.
cat >/etc/apt/apt.conf.d/52orbit-unattended <<'EOF'
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
systemctl enable --now unattended-upgrades

log "SSH: keys only"
cat >/etc/ssh/sshd_config.d/10-orbit.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
sshd -t && systemctl try-reload-or-restart ssh

log "User $ORBIT_USER"
if ! id "$ORBIT_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "Orbit" "$ORBIT_USER"
fi
install -d -m 0700 -o "$ORBIT_USER" -g "$ORBIT_USER" "$ORBIT_HOME/.ssh"
touch "$ORBIT_HOME/.ssh/authorized_keys"
if [ -n "${DEPLOY_PUBKEY:-}" ] && ! grep -qF "$DEPLOY_PUBKEY" "$ORBIT_HOME/.ssh/authorized_keys"; then
  echo "$DEPLOY_PUBKEY" >>"$ORBIT_HOME/.ssh/authorized_keys"
fi
chown "$ORBIT_USER:$ORBIT_USER" "$ORBIT_HOME/.ssh/authorized_keys"
chmod 600 "$ORBIT_HOME/.ssh/authorized_keys"
# The server's own key for cloning: add its public half to the repository as a read-only deploy key.
if [ ! -f "$ORBIT_HOME/.ssh/id_ed25519" ]; then
  sudo -u "$ORBIT_USER" ssh-keygen -q -t ed25519 -N "" -C "orbit@$(hostname)" -f "$ORBIT_HOME/.ssh/id_ed25519"
fi
sudo -u "$ORBIT_USER" bash -c 'ssh-keyscan -t ed25519 github.com 2>/dev/null >>~/.ssh/known_hosts; sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts'

log "Database volume at $DATA_MOUNT"
if [ -n "${ORBIT_VOLUME_ID:-}" ]; then
  device=/dev/disk/by-id/scsi-0HC_Volume_$ORBIT_VOLUME_ID
else
  mapfile -t volumes < <(ls /dev/disk/by-id/scsi-0HC_Volume_* 2>/dev/null || true)
  [ "${#volumes[@]}" -eq 1 ] || { echo "Attach exactly one Volume or set ORBIT_VOLUME_ID." >&2; exit 1; }
  device=${volumes[0]}
fi
[ -e "$device" ] || { echo "No Volume at $device." >&2; exit 1; }
current_mount=$(findmnt -n -o TARGET --source "$(readlink -f "$device")" || true)
if [ -n "$current_mount" ] && [ "$current_mount" != "$DATA_MOUNT" ]; then
  echo "The Volume is mounted at $current_mount. Create it without automount, or unmount it and remove its fstab line." >&2
  exit 1
fi
if ! blkid "$device" >/dev/null 2>&1; then
  mkfs.ext4 -q -L orbit-data "$device"
fi
uuid=$(blkid -s UUID -o value "$device")
install -d "$DATA_MOUNT"
grep -q "UUID=$uuid" /etc/fstab || echo "UUID=$uuid $DATA_MOUNT ext4 discard,nofail,defaults 0 2" >>/etc/fstab
mountpoint -q "$DATA_MOUNT" || mount "$DATA_MOUNT"

log "PostgreSQL $PG_VERSION (PGDG) and pgBackRest"
if [ ! -f /etc/apt/sources.list.d/pgdg.sources ] && [ ! -f /etc/apt/sources.list.d/pgdg.list ]; then
  apt-get install -yq postgresql-common
  /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
fi
# The cluster goes on the Volume, so the package must not create one in /var/lib.
install -d /etc/postgresql-common
if [ ! -f /etc/postgresql-common/createcluster.conf ] || ! grep -q '^create_main_cluster = false' /etc/postgresql-common/createcluster.conf; then
  echo "create_main_cluster = false" >>/etc/postgresql-common/createcluster.conf
fi
apt-get install -yq "postgresql-$PG_VERSION" pgbackrest
if ! pg_lsclusters -h | awk '{print $1" "$2}' | grep -qx "$PG_VERSION main"; then
  install -d -o postgres -g postgres -m 0700 "$(dirname "$PG_DATA")"
  pg_createcluster "$PG_VERSION" main -d "$PG_DATA" --start -- --data-checksums --encoding=UTF8 --locale=C.UTF-8
fi
existing_data=$(pg_lsclusters -h | awk -v v="$PG_VERSION" '$1==v && $2=="main" {print $6}')
[ "$existing_data" = "$PG_DATA" ] || { echo "Cluster $PG_VERSION/main lives in $existing_data, not on the Volume ($PG_DATA). Move it by hand." >&2; exit 1; }
systemctl enable --now "postgresql@$PG_VERSION-main"

log "Database role and database"
db_password=$(secret db-password)
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'orbit') THEN
    CREATE ROLE orbit LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END\$\$;
ALTER ROLE orbit PASSWORD '$db_password';
SQL
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'orbit'" | grep -q 1; then
  sudo -u postgres createdb -O orbit -E UTF8 orbit
fi
sudo -u postgres psql -q -c "REVOKE CONNECT ON DATABASE orbit FROM PUBLIC; GRANT CONNECT ON DATABASE orbit TO orbit;"

log "Caddy"
if [ ! -f /usr/share/keyrings/caddy-stable-archive-keyring.gpg ]; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' >/etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
fi
apt-get install -yq caddy

log "Node $NODE_VERSION, pnpm $PNPM_VERSION, pm2 and Bun $BUN_VERSION for $ORBIT_USER"
as_orbit '
  if ! command -v fnm >/dev/null; then
    curl -fsSL https://fnm.vercel.app/install | bash -s -- --install-dir "$HOME/.local/share/fnm" --skip-shell
    export PATH="$HOME/.local/share/fnm:$PATH"
    eval "$(fnm env --shell bash)"
  fi
  fnm ls | grep -q "v'"$NODE_VERSION"'" || fnm install '"$NODE_VERSION"'
  fnm default '"$NODE_VERSION"'
  fnm use '"$NODE_VERSION"'
  corepack enable
  corepack prepare pnpm@'"$PNPM_VERSION"' --activate
  command -v pm2 >/dev/null || npm install -g pm2@6
  if [ "$(bun --version 2>/dev/null)" != "'"$BUN_VERSION"'" ]; then
    curl -fsSL https://bun.sh/install | bash -s "bun-v'"$BUN_VERSION"'"
  fi
  grep -q "fnm env" ~/.bashrc || cat >>~/.bashrc <<'"'"'RC'"'"'
export PATH="$HOME/.local/share/fnm:$HOME/.bun/bin:$PATH"
eval "$(fnm env --use-on-cd --shell bash)"
RC
'
node_bin=$ORBIT_HOME/.local/share/fnm/node-versions/v$NODE_VERSION/installation/bin
env PATH="$node_bin:$PATH" "$node_bin/pm2" startup systemd -u "$ORBIT_USER" --hp "$ORBIT_HOME" >/dev/null
as_orbit 'pm2 describe pm2-logrotate >/dev/null 2>&1 || { pm2 install pm2-logrotate && pm2 set pm2-logrotate:max_size 50M && pm2 set pm2-logrotate:retain 14; }'

log "Orbit clone at $ORBIT_DIR"
if [ ! -d "$ORBIT_DIR/.git" ]; then
  if [ -z "${ORBIT_REPO:-}" ]; then
    warn "Set ORBIT_REPO and run again to clone."
  elif ! as_orbit "git clone '$ORBIT_REPO' '$ORBIT_DIR'"; then
    warn "Clone failed. Add this deploy key (read-only) to the repository, then run again:"
    cat "$ORBIT_HOME/.ssh/id_ed25519.pub"
  fi
fi

if [ -d "$ORBIT_DIR/.git" ]; then
  as_orbit "cd '$ORBIT_DIR' && pnpm install --frozen-lockfile"

  log "Caddyfile"
  install -m 0644 "$ORBIT_DIR/ops/caddy/Caddyfile" /etc/caddy/Caddyfile
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  systemctl enable caddy
  systemctl reload caddy || systemctl restart caddy

  log ".env"
  env_file=$ORBIT_DIR/.env
  if [ ! -f "$env_file" ]; then
    install -m 0600 -o "$ORBIT_USER" -g "$ORBIT_USER" "$ORBIT_DIR/.env.example" "$env_file"
    set_env() {
      (umask 077 && key=$1 value=$2 awk 'BEGIN { k = ENVIRON["key"]; v = ENVIRON["value"]; done = 0 }
        index($0, k "=") == 1 { print k "=" v; done = 1; next } { print }
        END { if (!done) print k "=" v }' "$env_file" >"$env_file.tmp")
      cat "$env_file.tmp" >"$env_file" && rm "$env_file.tmp"
    }
    set_env APP_ENV production
    set_env VITE_APP_ENV production
    set_env BASE_URL https://orbit.kaarel.dev
    set_env POSTGRES_URL "postgres://orbit:$db_password@127.0.0.1:5432/orbit"
    set_env AUTH_SECRET "$(openssl rand -base64 48 | tr -d '\n')"
    set_env ENCRYPTION_KEYS "v1:$(openssl rand -base64 32)"
    set_env HETZNER_API_BASE ""
    set_env ASSISTANT_FAKE_MODEL ""
    set_env AGENT_BINARY_PATH "$ORBIT_DIR/agent/dist/orbit-agent"
    warn "Wrote $env_file with fresh AUTH_SECRET, ENCRYPTION_KEYS and POSTGRES_URL. Fill in the rest (docs/deploy.md), then deploy."
  fi
fi

log "Postgres settings"
mem_gb=$(awk '/MemTotal/ { printf "%d", $2 / 1024 / 1024 + 0.5 }' /proc/meminfo)
cores=$(nproc)
backups_configured=0
if [ -n "${ORBIT_BACKUP_S3_BUCKET:-}" ] && [ -n "${ORBIT_BACKUP_S3_ACCESS_KEY:-}" ] && [ -n "${ORBIT_BACKUP_S3_SECRET_KEY:-}" ] && [ -d "$ORBIT_DIR/node_modules" ]; then
  backups_configured=1
fi
render() {
  # $1 = pgbackrest|postgres. The renderer is Orbit's own (scripts/ops/own-postgres-config.ts).
  sudo -u "$ORBIT_USER" -H env -i HOME="$ORBIT_HOME" PATH="$node_bin:/usr/bin:/bin" \
    ORBIT_PG_MEMORY_GB="$mem_gb" ORBIT_PG_CORES="$cores" ORBIT_PG_DATA="$PG_DATA" ORBIT_PG_ARCHIVE="$backups_configured" \
    ORBIT_BACKUP_S3_ENDPOINT="https://${ORBIT_BACKUP_S3_REGION:-fsn1}.your-objectstorage.com" \
    ORBIT_BACKUP_S3_REGION="${ORBIT_BACKUP_S3_REGION:-fsn1}" ORBIT_BACKUP_S3_BUCKET="${ORBIT_BACKUP_S3_BUCKET:-}" \
    ORBIT_BACKUP_S3_ACCESS_KEY="${ORBIT_BACKUP_S3_ACCESS_KEY:-}" ORBIT_BACKUP_S3_SECRET_KEY="${ORBIT_BACKUP_S3_SECRET_KEY:-}" \
    ORBIT_BACKUP_CIPHER_PASS="${cipher_pass:-}" \
    bash -c "cd '$ORBIT_DIR' && node_modules/.bin/tsx scripts/ops/render-own-postgres.ts $1"
}
conf_dir=/etc/postgresql/$PG_VERSION/main/conf.d
if [ -d "$ORBIT_DIR/node_modules" ]; then
  if [ "$backups_configured" = 1 ]; then
    log "pgBackRest to Object Storage (bucket $ORBIT_BACKUP_S3_BUCKET)"
    # The cipher pass encrypts the repository. Losing it loses every backup: copy /etc/orbit/backup-cipher-pass
    # to the operator password manager.
    cipher_pass=$(secret backup-cipher-pass)
    install -d -o postgres -g postgres -m 0750 /etc/pgbackrest /var/log/pgbackrest /var/spool/pgbackrest
    (umask 027 && render pgbackrest >/etc/pgbackrest/pgbackrest.conf.new)
    chown postgres:postgres /etc/pgbackrest/pgbackrest.conf.new
    mv /etc/pgbackrest/pgbackrest.conf.new /etc/pgbackrest/pgbackrest.conf
  fi
  render postgres >"$conf_dir/90-orbit.conf.new"
  if cmp -s "$conf_dir/90-orbit.conf.new" "$conf_dir/90-orbit.conf"; then
    rm "$conf_dir/90-orbit.conf.new"
  else
    mv "$conf_dir/90-orbit.conf.new" "$conf_dir/90-orbit.conf"
    chown postgres:postgres "$conf_dir/90-orbit.conf"
    # archive_mode and shared_preload_libraries need a restart, not a reload. Only when the file changed.
    systemctl restart "postgresql@$PG_VERSION-main"
  fi
else
  warn "Postgres keeps its defaults until the clone has node_modules. Run this script again after cloning."
fi

if [ "$backups_configured" = 1 ]; then
  pgb() { sudo -u postgres pgbackrest --config=/etc/pgbackrest/pgbackrest.conf --stanza="$STANZA" "$@"; }
  pgb stanza-create
  pgb check

  cat >/etc/systemd/system/orbit-pgbackrest@.service <<EOF
[Unit]
Description=pgBackRest %i backup of Orbit's database
After=postgresql@$PG_VERSION-main.service

[Service]
Type=oneshot
User=postgres
ExecStart=/usr/bin/pgbackrest --config=/etc/pgbackrest/pgbackrest.conf --stanza=$STANZA --type=%i backup
# Dead man's switch: put a Sentry cron or healthchecks.io URL in /etc/orbit/backup-ping-url.
ExecStartPost=/bin/sh -c 'test -s /etc/orbit/backup-ping-url && curl -fsS -m 10 "\$(cat /etc/orbit/backup-ping-url)" >/dev/null || true'
EOF
  cat >/etc/systemd/system/orbit-pgbackrest-full.timer <<'EOF'
[Unit]
Description=Weekly full backup of Orbit's database

[Timer]
OnCalendar=Sun *-*-* 03:15:00 UTC
Persistent=true
Unit=orbit-pgbackrest@full.service

[Install]
WantedBy=timers.target
EOF
  cat >/etc/systemd/system/orbit-pgbackrest-diff.timer <<'EOF'
[Unit]
Description=Daily differential backup of Orbit's database

[Timer]
OnCalendar=Mon..Sat *-*-* 03:15:00 UTC
Persistent=true
Unit=orbit-pgbackrest@diff.service

[Install]
WantedBy=timers.target
EOF
  # The ping URL file is readable by postgres, which runs the backups.
  touch "$SECRETS_DIR/backup-ping-url"
  chown root:postgres "$SECRETS_DIR" "$SECRETS_DIR/backup-ping-url"
  chmod 0750 "$SECRETS_DIR"
  chmod 0640 "$SECRETS_DIR/backup-ping-url"
  systemctl daemon-reload
  systemctl enable --now orbit-pgbackrest-full.timer orbit-pgbackrest-diff.timer
  if ! pgb info --output=json | jq -e '.[0].backup | length > 0' >/dev/null; then
    log "First full backup"
    systemctl start orbit-pgbackrest@full.service
  fi
else
  warn "Backups are OFF. Set ORBIT_BACKUP_S3_* in /root/orbit-setup.env and run again."
fi

log "Done"
cat <<EOF
Server is ready.
  Deploy key for the repository (read-only): $(cat "$ORBIT_HOME/.ssh/id_ed25519.pub")
  Host key fingerprint for secrets.HOST_FINGERPRINT: $(ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub | cut -d' ' -f2)
  Secrets kept in $SECRETS_DIR (root only). Copy backup-cipher-pass to the password manager.
Next: finish $ORBIT_DIR/.env, then as $ORBIT_USER: cd ~/orbit && bash ops/deploy.sh
EOF
