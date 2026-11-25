// Dokkr launches every server with the workspace's SSH keys for root and no root password.
export function sshTarget(host: string | null) {
  return `root@${host ?? "<server-ip>"}`;
}

export function sshLogin(host: string | null) {
  return `ssh ${sshTarget(host)}`;
}
