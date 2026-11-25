// Automatic updates on app servers. cloud-init writes these files on a new server, and the agent
// writes them again at every start, so older and adopted servers get changes too. The agent imports this file.
import { DOCKER_MAJOR } from "./host-runtime";

export const UNATTENDED_UPGRADES_PATH =
  "/etc/apt/apt.conf.d/52orbit-unattended-upgrades";
export const NEEDRESTART_PATH = "/etc/needrestart/conf.d/90-orbit.conf";
export const DOCKER_PIN_PATH = "/etc/apt/preferences.d/docker";
export const CADDY_PIN_PATH = "/etc/apt/preferences.d/caddy";

// Docker and Caddy come from their own apt repositories, which the Ubuntu security origins do not
// cover. The pins below keep both on one major version, so only patch and minor releases install.
export const UNATTENDED_UPGRADES = `Unattended-Upgrade::Allowed-Origins {
  "\${distro_id}:\${distro_codename}-security";
  "\${distro_id}ESMApps:\${distro_codename}-apps-security";
  "\${distro_id}ESM:\${distro_codename}-infra-security";
};
Unattended-Upgrade::Origins-Pattern {
  "site=download.docker.com";
  "site=dl.cloudsmith.io";
};
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
`;

// Security updates within the major version still install.
export const DOCKER_PIN = `Package: docker-ce docker-ce-cli docker-ce-rootless-extras
Pin: version 5:${DOCKER_MAJOR}.*
Pin-Priority: 1001
`;

export const CADDY_PIN = `Package: caddy
Pin: version 2.*
Pin-Priority: 1001
`;

// Restarts services that still run an old library after an update, without asking. The agent is
// left out: a restart would cut a running build, and it updates itself.
export const NEEDRESTART = `$nrconf{restart} = 'a';
$nrconf{override_rc}{qr(^orbit-agent)} = 0;
`;

// The pins come first: the agent writes the files in this order, so the new origins never apply without them.
export const HOST_PATCHING_FILES = [
  { path: DOCKER_PIN_PATH, content: DOCKER_PIN },
  { path: CADDY_PIN_PATH, content: CADDY_PIN },
  { path: NEEDRESTART_PATH, content: NEEDRESTART },
  { path: UNATTENDED_UPGRADES_PATH, content: UNATTENDED_UPGRADES },
] as const;
