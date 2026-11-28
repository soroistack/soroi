// cloud-init user data for managed Postgres servers and test-restore workers. Pure function.
// Every file goes in base64, so no value can break the YAML.
import type { AgentConfigFile } from "~/features/databases/agent-protocol";
import { POSTGRES_PORT } from "~/features/databases/databases";
import {
  renderPgHba,
  renderPostgresConf,
  TLS_CERT_FILE,
  TLS_KEY_FILE,
  ufwRuleArgs,
} from "~/features/databases/engines/postgres/postgres-config";

// Hetzner refuses user data over 32 KiB.
export const MAX_USER_DATA_BYTES = 32 * 1024;

export const AGENT_CONFIG_PATH = "/etc/dokkr/agent.json";
export const AGENT_BINARY_PATH = "/usr/local/bin/dokkr-agent";
export const SETUP_STATE_PATH = "/var/lib/dokkr-agent/setup-state";
export const PGDATA_ROOT = "/var/lib/postgresql";

export function volumeDevice(volumeId: number) {
  return `/dev/disk/by-id/scsi-0HC_Volume_${volumeId}`;
}

export function pgDataPath(version: string) {
  return `${PGDATA_ROOT}/${version}/main`;
}

export interface CloudInitInput {
  // "restore" servers start empty and wait for the agent's restore command.
  role: "database" | "restore" | "test-restore";
  baseUrl: string;
  bootstrapToken: string;
  agentSha256: string;
  pgVersion: string;
  stanza: string;
  server: { memoryGb: number; cores: number };
  volumeId: number | null;
  privateNetworkCidr: string | null;
  publicAccess: boolean;
  allowedCidrs: string[];
  // Rendered pgbackrest.conf with S3 keys and cipher pass. Null on test-restore workers: their config comes with the command.
  pgbackrestConfig: string | null;
}

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function b64(text: string) {
  return Buffer.from(text, "utf8").toString("base64");
}

const UNITS = {
  agent: `[Unit]
Description=Dokkr database agent
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=${AGENT_BINARY_PATH} run
Restart=always
RestartSec=5
User=root
NoNewPrivileges=false

[Install]
WantedBy=multi-user.target
`,
  backup: `[Unit]
Description=pgBackRest %i backup
After=postgresql.service

[Service]
Type=oneshot
User=postgres
ExecStart=/usr/bin/pgbackrest --stanza=STANZA --type=%i backup
`,
  fullTimer: `[Unit]
Description=Weekly full pgBackRest backup

[Timer]
OnCalendar=Sun *-*-* 01:00:00
RandomizedDelaySec=2h
Persistent=true
Unit=dokkr-backup@full.service

[Install]
WantedBy=timers.target
`,
  diffTimer: `[Unit]
Description=Daily differential pgBackRest backup

[Timer]
OnCalendar=Mon..Sat *-*-* 01:00:00
RandomizedDelaySec=2h
Persistent=true
Unit=dokkr-backup@diff.service

[Install]
WantedBy=timers.target
`,
  // Only root may reach the metadata service. It serves the user data, which holds the backup keys.
  metadataGuard: `[Unit]
Description=Block the cloud metadata service for non-root users
After=network-online.target ufw.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/iptables -I OUTPUT -d 169.254.169.254 -m owner ! --uid-owner 0 -j REJECT

[Install]
WantedBy=multi-user.target
`,
};

function setupScript(input: CloudInitInput) {
  const version = input.pgVersion;
  if (!/^\d{2}$/.test(version))
    throw new Error(`Invalid Postgres version "${version}".`);
  const ufwRules = ufwRuleArgs({
    privateNetworkCidr: input.privateNetworkCidr,
    publicAccess: input.publicAccess,
    allowedCidrs: input.allowedCidrs,
    port: POSTGRES_PORT,
  })
    .map((args) => `ufw ${args.join(" ")}`)
    .join("\n");
  const confDir = `/etc/postgresql/${version}/main`;
  const isServer = input.role !== "test-restore";
  const volumeSteps =
    input.volumeId === null
      ? ""
      : `
step volume
VOLUME=${shellQuote(volumeDevice(input.volumeId))}
for i in $(seq 1 90); do [ -e "$VOLUME" ] && break; sleep 2; done
[ -e "$VOLUME" ]
blkid "$VOLUME" >/dev/null 2>&1 || mkfs.ext4 -q -m 0 "$VOLUME"
UUID=$(blkid -s UUID -o value "$VOLUME")
mkdir -p ${PGDATA_ROOT}
grep -q "UUID=$UUID" /etc/fstab || echo "UUID=$UUID ${PGDATA_ROOT} ext4 defaults,noatime,nofail,discard 0 2" >> /etc/fstab
mountpoint -q ${PGDATA_ROOT} || mount ${PGDATA_ROOT}
`;
  const serverSteps = isServer
    ? `
step cluster
if [ ! -d ${PGDATA_ROOT}/${version}/main ]; then
  pg_createcluster ${version} main -- --data-checksums --auth-local=peer --auth-host=scram-sha-256
fi
install -o postgres -g postgres -m 0644 /etc/dokkr/postgresql.conf ${confDir}/conf.d/90-dokkr.conf
install -o postgres -g postgres -m 0640 /etc/dokkr/pg_hba.conf ${confDir}/pg_hba.conf
[ -f ${confDir}/conf.d/95-listen.conf ] || echo "listen_addresses = 'localhost'" > ${confDir}/conf.d/95-listen.conf
mkdir -p /etc/postgresql-tls
if [ ! -f ${TLS_KEY_FILE} ]; then
  openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -days 3650 -subj "/CN=$(hostname)" -keyout ${TLS_KEY_FILE} -out ${TLS_CERT_FILE}
fi
chown -R postgres:postgres /etc/postgresql-tls
chmod 0600 ${TLS_KEY_FILE}

step pgbackrest
rm -f /etc/pgbackrest.conf
mkdir -p /etc/pgbackrest /var/spool/pgbackrest /var/log/pgbackrest
install -o postgres -g postgres -m 0640 /etc/dokkr/pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
rm -f /etc/dokkr/pgbackrest.conf
chown postgres:postgres /var/spool/pgbackrest /var/log/pgbackrest
sed -i "s/STANZA/${input.stanza}/" /etc/systemd/system/dokkr-backup@.service
systemctl daemon-reload
systemctl enable postgresql@${version}-main
systemctl restart postgresql@${version}-main
${
  input.role === "database"
    ? `runuser -u postgres -- pgbackrest --stanza=${input.stanza} stanza-create`
    : "# A restore server creates its stanza after the restore."
}
systemctl enable --now dokkr-backup-full.timer dokkr-backup-diff.timer

step firewall
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
${ufwRules}
ufw --force enable
`
    : "";
  return `#!/bin/bash
# Dokkr database server setup. Runs once from cloud-init.
set -euo pipefail
exec >>/var/log/dokkr-setup.log 2>&1
export DEBIAN_FRONTEND=noninteractive
mkdir -p /var/lib/dokkr-agent
STEP=start
step() { STEP="$1"; echo "running $1 $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}; }
trap 'echo "failed $STEP $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}' ERR

step hardening
systemctl disable --now ssh.socket ssh.service || true
systemctl mask ssh.socket ssh.service || true
systemctl enable --now dokkr-metadata-guard.service

step agent
curl -fsSL --retry 10 --retry-delay 5 ${shellQuote(`${input.baseUrl}/api/agent/binary`)} -o ${AGENT_BINARY_PATH}.new
echo ${shellQuote(`${input.agentSha256}  ${AGENT_BINARY_PATH}.new`)} | sha256sum -c -
chmod 0755 ${AGENT_BINARY_PATH}.new
mv ${AGENT_BINARY_PATH}.new ${AGENT_BINARY_PATH}
systemctl daemon-reload
systemctl enable --now dokkr-agent.service
${volumeSteps}
step packages
apt-get update -q
apt-get install -y -q postgresql-common ca-certificates curl ufw unattended-upgrades
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
mkdir -p /etc/postgresql-common/createcluster.d
echo "create_main_cluster = false" > /etc/postgresql-common/createcluster.d/dokkr.conf
apt-get install -y -q postgresql-${version} pgbackrest
printf 'APT::Periodic::Update-Package-Lists "1";\\nAPT::Periodic::Unattended-Upgrade "1";\\n' > /etc/apt/apt.conf.d/20auto-upgrades
${serverSteps}
echo "done setup $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}
`;
}

interface UserDataFile {
  path: string;
  permissions: string;
  content: string;
}

export function renderCloudInit(input: CloudInitInput) {
  if (!/^[0-9a-f]{64}$/.test(input.agentSha256)) {
    throw new Error("The agent sha256 must be 64 hex characters.");
  }
  const isServer = input.role !== "test-restore";
  if (
    isServer &&
    (input.pgbackrestConfig === null || input.volumeId === null)
  ) {
    throw new Error(
      "A database server needs a volume and a pgBackRest config.",
    );
  }
  const agentConfig: AgentConfigFile = {
    baseUrl: input.baseUrl,
    bootstrapToken: input.bootstrapToken,
    mode: isServer ? "database" : "test-restore",
    pgVersion: input.pgVersion,
    stanza: input.stanza,
    privateNetworkCidr: input.privateNetworkCidr,
    volumeDevice: input.volumeId === null ? null : volumeDevice(input.volumeId),
  };
  const files: UserDataFile[] = [
    {
      path: AGENT_CONFIG_PATH,
      permissions: "0600",
      content: `${JSON.stringify(agentConfig, null, 2)}\n`,
    },
    {
      path: "/etc/systemd/system/dokkr-agent.service",
      permissions: "0644",
      content: UNITS.agent,
    },
    {
      path: "/etc/systemd/system/dokkr-metadata-guard.service",
      permissions: "0644",
      content: UNITS.metadataGuard,
    },
    {
      path: "/usr/local/sbin/dokkr-setup",
      permissions: "0700",
      content: setupScript(input),
    },
  ];
  if (isServer && input.pgbackrestConfig !== null) {
    files.push(
      {
        path: "/etc/dokkr/postgresql.conf",
        permissions: "0644",
        content: renderPostgresConf({
          memoryGb: input.server.memoryGb,
          cores: input.server.cores,
          stanza: input.stanza,
          archive: true,
        }),
      },
      {
        path: "/etc/dokkr/pg_hba.conf",
        permissions: "0644",
        content: renderPgHba({
          privateNetworkCidr: input.privateNetworkCidr,
          publicAccess: input.publicAccess,
          allowedCidrs: input.allowedCidrs,
        }),
      },
      {
        path: "/etc/dokkr/pgbackrest.conf",
        permissions: "0600",
        content: input.pgbackrestConfig,
      },
      {
        path: "/etc/systemd/system/dokkr-backup@.service",
        permissions: "0644",
        content: UNITS.backup,
      },
      {
        path: "/etc/systemd/system/dokkr-backup-full.timer",
        permissions: "0644",
        content: UNITS.fullTimer,
      },
      {
        path: "/etc/systemd/system/dokkr-backup-diff.timer",
        permissions: "0644",
        content: UNITS.diffTimer,
      },
    );
  }
  const yaml = [
    "#cloud-config",
    "ssh_pwauth: false",
    "disable_root: true",
    "write_files:",
    ...files.flatMap((file) => [
      `  - path: ${file.path}`,
      `    permissions: '${file.permissions}'`,
      "    encoding: b64",
      `    content: ${b64(file.content)}`,
    ]),
    "runcmd:",
    "  - [/usr/local/sbin/dokkr-setup]",
    "",
  ].join("\n");
  if (Buffer.byteLength(yaml) > MAX_USER_DATA_BYTES) {
    throw new Error("The cloud-init user data is over 32 KiB.");
  }
  return yaml;
}

// For tests and debugging: the files of rendered user data, decoded.
export function decodeCloudInitFiles(userData: string) {
  const files = new Map<string, { permissions: string; content: string }>();
  const pattern =
    /- path: (\S+)\n {4}permissions: '(\d+)'\n {4}encoding: b64\n {4}content: (\S+)/g;
  for (const match of userData.matchAll(pattern)) {
    const [, path, permissions, content] = match;
    if (!path || !permissions || !content) continue;
    files.set(path, {
      permissions,
      content: Buffer.from(content, "base64").toString("utf8"),
    });
  }
  return files;
}
