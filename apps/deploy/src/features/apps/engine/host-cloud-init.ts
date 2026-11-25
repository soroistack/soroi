// cloud-init user data for app servers: the managed server profile plus the Dokkr agent in host
// mode. Pure function. Every file goes in base64, so no value can break the YAML.
import type { HostAgentConfigFile } from "~/features/databases/agent-protocol";
import {
  AGENT_BINARY_PATH,
  AGENT_CONFIG_PATH,
  MAX_USER_DATA_BYTES,
  SETUP_STATE_PATH,
} from "~/features/databases/engines/postgres/cloud-init";

import {
  CADDY_ADMIN_ADDRESS,
  DOCKER_MAJOR,
  DOCKER_NETWORK,
  RAILPACK_SHA256,
  RAILPACK_VERSION,
} from "./host-runtime";

export interface HostCloudInitInput {
  orbitBaseUrl: string;
  // One-time. The agent swaps it for its own token on first start.
  bootstrapToken: string;
  agentBinaryUrl: string;
  agentSha256: string;
  sshKeys?: string[];
  swapMb: number;
  timezone?: string;
}

const SSH_KEY =
  /^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com) [A-Za-z0-9+/]+={0,3}( [^\r\n]{0,200})?$/;
const TIMEZONE = /^[A-Za-z]+(\/[A-Za-z0-9_+-]+){0,2}$/;

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function b64(text: string) {
  return Buffer.from(text, "utf8").toString("base64");
}

const SETUP_SCRIPT_PATH = "/usr/local/sbin/orbit-setup";

const RAILPACK_URL = `https://github.com/railwayapp/railpack/releases/download/v${RAILPACK_VERSION}/railpack-v${RAILPACK_VERSION}-x86_64-unknown-linux-musl.tar.gz`;

const FILES = {
  sshd: `PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
MaxAuthTries 3
`,
  unattended: `Unattended-Upgrade::Allowed-Origins {
  "\${distro_id}:\${distro_codename}-security";
  "\${distro_id}ESMApps:\${distro_codename}-apps-security";
  "\${distro_id}ESM:\${distro_codename}-infra-security";
};
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
`,
  autoUpgrades: `APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
`,
  fail2ban: `[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
`,
  journald: `[Journal]
SystemMaxUse=500M
SystemMaxFileSize=50M
MaxRetentionSec=1month
`,
  // Keeps Docker on one major version. Security updates within it still install.
  dockerPin: `Package: docker-ce docker-ce-cli docker-ce-rootless-extras
Pin: version 5:${DOCKER_MAJOR}.*
Pin-Priority: 1001
`,
  // live-restore keeps apps running while unattended upgrades restart the Docker daemon.
  dockerDaemon: `${JSON.stringify(
    {
      "log-driver": "local",
      "log-opts": { "max-size": "10m", "max-file": "3" },
      "live-restore": true,
    },
    null,
    2,
  )}\n`,
  // The agent loads routes through the admin API. Caddy resumes the last loaded config after a reboot.
  caddyfile: `{
\tadmin ${CADDY_ADMIN_ADDRESS}
}
`,
  caddyUnit: `[Service]
ExecStart=
ExecStart=/usr/bin/caddy run --environ --resume --config /etc/orbit/Caddyfile
ExecReload=
ExecReload=/bin/true
`,
  agentUnit: `[Unit]
Description=Dokkr host agent
After=network-online.target docker.service
Wants=network-online.target

[Service]
ExecStart=${AGENT_BINARY_PATH} run
Restart=always
RestartSec=5
User=root

[Install]
WantedBy=multi-user.target
`,
  // Only root may reach the metadata service, and no container may. It serves this user data.
  metadataGuard: `[Unit]
Description=Block the cloud metadata service for apps
After=docker.service ufw.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/iptables -I OUTPUT -d 169.254.169.254 -m owner ! --uid-owner 0 -j REJECT
ExecStart=/usr/sbin/iptables -I DOCKER-USER -d 169.254.169.254 -j REJECT

[Install]
WantedBy=multi-user.target
`,
};

function setupScript(input: HostCloudInitInput) {
  const timezone = input.timezone ?? "UTC";
  const swap =
    input.swapMb > 0
      ? `
step swap
if [ ! -f /swapfile ]; then
  fallocate -l ${input.swapMb}M /swapfile
  chmod 0600 /swapfile
  mkswap /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi
swapon /swapfile || true
echo "vm.swappiness=10" > /etc/sysctl.d/90-orbit-swap.conf
sysctl -q -p /etc/sysctl.d/90-orbit-swap.conf
`
      : "";
  return `#!/bin/bash
# Dokkr app server setup. Runs once from cloud-init.
set -euo pipefail
exec >>/var/log/orbit-setup.log 2>&1
export DEBIAN_FRONTEND=noninteractive
mkdir -p /var/lib/orbit-agent
chmod 0700 /var/lib/orbit-agent
STEP=start
step() { STEP="$1"; echo "running $1 $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}; }
trap 'echo "failed $STEP $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}' ERR

step agent
curl -fsSL --retry 10 --retry-delay 5 ${shellQuote(input.agentBinaryUrl)} -o ${AGENT_BINARY_PATH}.new
echo ${shellQuote(`${input.agentSha256}  ${AGENT_BINARY_PATH}.new`)} | sha256sum -c -
chmod 0755 ${AGENT_BINARY_PATH}.new
mv ${AGENT_BINARY_PATH}.new ${AGENT_BINARY_PATH}
systemctl daemon-reload
systemctl enable --now orbit-agent.service

step ssh
passwd -l root
systemctl reload ssh || systemctl reload sshd || true

step time
timedatectl set-timezone ${shellQuote(timezone)}
timedatectl set-ntp true
systemctl restart systemd-journald
${swap}
step packages
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg git ufw fail2ban unattended-upgrades debian-keyring debian-archive-keyring apt-transport-https
install -m 0755 -d /etc/apt/keyrings
CODENAME=$(. /etc/os-release && echo "$VERSION_CODENAME")
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $CODENAME stable" > /etc/apt/sources.list.d/docker.list
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/caddy.gpg
echo "deb [signed-by=/etc/apt/keyrings/caddy.gpg] https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main" > /etc/apt/sources.list.d/caddy.list
apt-get update -q
apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin caddy
systemctl enable --now fail2ban
systemctl restart fail2ban

step firewall
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443
ufw --force enable

step docker
systemctl enable --now docker
systemctl restart docker
docker network inspect ${DOCKER_NETWORK} >/dev/null 2>&1 || docker network create --driver bridge ${DOCKER_NETWORK}
systemctl enable --now orbit-metadata-guard.service

step caddy
systemctl daemon-reload
systemctl enable caddy
systemctl restart caddy

step railpack
curl -fsSL --retry 5 ${shellQuote(RAILPACK_URL)} -o /tmp/railpack.tgz
echo ${shellQuote(`${RAILPACK_SHA256}  /tmp/railpack.tgz`)} | sha256sum -c -
tar -xzf /tmp/railpack.tgz -C /usr/local/bin railpack
chmod 0755 /usr/local/bin/railpack
rm -f /tmp/railpack.tgz

echo "done setup $(date -u +%FT%TZ)" > ${SETUP_STATE_PATH}
`;
}

interface UserDataFile {
  path: string;
  permissions: string;
  content: string;
}

function checkInput(input: HostCloudInitInput) {
  if (!/^[0-9a-f]{64}$/.test(input.agentSha256)) {
    throw new Error("The agent sha256 must be 64 hex characters.");
  }
  for (const url of [input.orbitBaseUrl, input.agentBinaryUrl]) {
    if (!url.startsWith("https://") && !url.startsWith("http://")) {
      throw new Error("Dokkr URLs must be http(s).");
    }
  }
  if (
    !Number.isInteger(input.swapMb) ||
    input.swapMb < 0 ||
    input.swapMb > 65_536
  ) {
    throw new Error("Swap must be 0 to 65536 MB.");
  }
  if (input.timezone !== undefined && !TIMEZONE.test(input.timezone)) {
    throw new Error("Invalid timezone.");
  }
  const sshKeys = (input.sshKeys ?? []).map((key) => key.trim());
  for (const key of sshKeys) {
    if (!SSH_KEY.test(key)) throw new Error("Invalid SSH public key.");
  }
  return { sshKeys };
}

// Every file an app server needs, the agent config with its bootstrap token included.
function hostFiles(input: HostCloudInitInput): UserDataFile[] {
  const agentConfig: HostAgentConfigFile = {
    baseUrl: input.orbitBaseUrl,
    bootstrapToken: input.bootstrapToken,
    mode: "host",
  };
  return [
    {
      path: AGENT_CONFIG_PATH,
      permissions: "0600",
      content: `${JSON.stringify(agentConfig, null, 2)}\n`,
    },
    {
      path: "/etc/ssh/sshd_config.d/10-orbit.conf",
      permissions: "0644",
      content: FILES.sshd,
    },
    {
      path: "/etc/apt/apt.conf.d/52orbit-unattended-upgrades",
      permissions: "0644",
      content: FILES.unattended,
    },
    {
      path: "/etc/apt/apt.conf.d/20auto-upgrades",
      permissions: "0644",
      content: FILES.autoUpgrades,
    },
    {
      path: "/etc/apt/preferences.d/docker",
      permissions: "0644",
      content: FILES.dockerPin,
    },
    {
      path: "/etc/docker/daemon.json",
      permissions: "0644",
      content: FILES.dockerDaemon,
    },
    {
      path: "/etc/fail2ban/jail.d/orbit.local",
      permissions: "0644",
      content: FILES.fail2ban,
    },
    {
      path: "/etc/systemd/journald.conf.d/orbit.conf",
      permissions: "0644",
      content: FILES.journald,
    },
    {
      path: "/etc/orbit/Caddyfile",
      permissions: "0644",
      content: FILES.caddyfile,
    },
    {
      path: "/etc/systemd/system/caddy.service.d/orbit.conf",
      permissions: "0644",
      content: FILES.caddyUnit,
    },
    {
      path: "/etc/systemd/system/orbit-agent.service",
      permissions: "0644",
      content: FILES.agentUnit,
    },
    {
      path: "/etc/systemd/system/orbit-metadata-guard.service",
      permissions: "0644",
      content: FILES.metadataGuard,
    },
    {
      path: SETUP_SCRIPT_PATH,
      permissions: "0700",
      content: setupScript(input),
    },
  ];
}

export function renderHostCloudInit(input: HostCloudInitInput) {
  const { sshKeys } = checkInput(input);
  const files = hostFiles(input);
  const yaml = [
    "#cloud-config",
    "ssh_pwauth: false",
    "disable_root: false",
    ...(sshKeys.length > 0
      ? [
          "ssh_authorized_keys:",
          ...sshKeys.map((key) => `  - ${JSON.stringify(key)}`),
        ]
      : []),
    "write_files:",
    ...files.flatMap((file) => [
      `  - path: ${file.path}`,
      `    permissions: '${file.permissions}'`,
      "    encoding: b64",
      `    content: ${b64(file.content)}`,
    ]),
    "runcmd:",
    `  - [${SETUP_SCRIPT_PATH}]`,
    "",
  ].join("\n");
  if (Buffer.byteLength(yaml) > MAX_USER_DATA_BYTES) {
    throw new Error("The cloud-init user data is over 32 KiB.");
  }
  return yaml;
}

// The same setup as a bash script, for a server Dokkr did not create. The owner runs it as root.
// It refuses servers that still run something: the setup resets the firewall and SSH settings,
// and Caddy needs ports 80 and 443.
export function renderHostInstallScript(input: HostCloudInitInput) {
  checkInput(input);
  const writes = hostFiles(input).flatMap((file) => [
    `mkdir -p ${shellQuote(posixDirname(file.path))}`,
    `echo ${shellQuote(b64(file.content))} | base64 -d > ${shellQuote(file.path)}`,
    `chmod ${file.permissions} ${shellQuote(file.path)}`,
  ]);
  // The body is one function, so bash reads the whole script before it runs anything.
  // A command that reads stdin can then not eat the rest of a piped script.
  return `#!/bin/bash
# Turns this server into a Dokkr app server.
set -euo pipefail
fail() { echo "Dokkr: $1" >&2; exit 1; }

main() {
  [ "$(id -u)" -eq 0 ] || fail "Run this as root."
  [ "$(uname -m)" = "x86_64" ] || fail "App servers need an x86 server."
  . /etc/os-release
  [ "$ID" = "ubuntu" ] && [ "$VERSION_ID" = "24.04" ] || fail "App servers need Ubuntu 24.04. Rebuild the server with Ubuntu 24.04 first."
  [ ! -e ${AGENT_CONFIG_PATH} ] || fail "This server is already a Dokkr app server."
  grep -qE '^(ssh-|ecdsa-|sk-)' /root/.ssh/authorized_keys 2>/dev/null || fail "Add an SSH key for root first. The setup turns off password login."
  if ss -Hltn '( sport = :80 or sport = :443 )' | grep -q .; then
    fail "Something already uses port 80 or 443. Rebuild the server with Ubuntu 24.04 first."
  fi

  umask 077
${writes.map((line) => `  ${line}`).join("\n")}

  # The setup runs with cloud-init's umask. Under 077 apt's sandbox user cannot read the repository keys.
  umask 022
  echo "Dokkr: installing Docker, Caddy and the agent. This takes a few minutes."
  if ${SETUP_SCRIPT_PATH} </dev/null; then
    echo "Dokkr: done. The server shows as connected in Dokkr within a minute."
  else
    tail -n 30 /var/log/orbit-setup.log >&2 || true
    fail "Setup failed. The full log is in /var/log/orbit-setup.log."
  fi
}

main
`;
}

function posixDirname(path: string) {
  return path.slice(0, path.lastIndexOf("/")) || "/";
}
