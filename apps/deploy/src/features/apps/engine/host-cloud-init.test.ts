import { describe, expect, it } from "vitest";
import { hostAgentConfigSchema } from "~/features/databases/agent-protocol";
import {
  decodeCloudInitFiles,
  MAX_USER_DATA_BYTES,
} from "~/features/databases/engines/postgres/cloud-init";

import { renderHostCloudInit } from "./host-cloud-init";
import { RAILPACK_SHA256, RAILPACK_VERSION } from "./host-runtime";

const BOOTSTRAP = "ohb_bootstrap-token-0123456789abcdef";
const SHA = "a".repeat(64);
const KEY =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGb0VwPq2q8nM1cX3kQ1n7x8y9z0a1b2c3d4e5f6g7h8 kaarel@laptop";

function render(
  overrides: Partial<Parameters<typeof renderHostCloudInit>[0]> = {},
) {
  return renderHostCloudInit({
    dokkrBaseUrl: "https://dokkr.dev",
    bootstrapToken: BOOTSTRAP,
    agentBinaryUrl: "https://dokkr.dev/api/agent/binary",
    agentSha256: SHA,
    sshKeys: [KEY],
    swapMb: 2048,
    ...overrides,
  });
}

describe("host cloud-init", () => {
  it("stays under the user data limit and holds no secret but the bootstrap token", () => {
    const userData = render();
    expect(Buffer.byteLength(userData)).toBeLessThan(MAX_USER_DATA_BYTES / 2);
    const files = decodeCloudInitFiles(userData);
    const config = files.get("/etc/dokkr/agent.json");
    expect(config?.permissions).toBe("0600");
    expect(
      hostAgentConfigSchema.parse(JSON.parse(config?.content ?? "{}")),
    ).toEqual({
      baseUrl: "https://dokkr.dev",
      bootstrapToken: BOOTSTRAP,
      mode: "host",
    });
    for (const [path, file] of files) {
      if (path !== "/etc/dokkr/agent.json")
        expect(file.content).not.toContain(BOOTSTRAP);
    }
    expect(userData).not.toContain(BOOTSTRAP);
  });

  it("renders the managed server profile", () => {
    const userData = render();
    expect(userData).toContain("ssh_pwauth: false");
    expect(userData).toContain(
      `ssh_authorized_keys:\n  - ${JSON.stringify(KEY)}`,
    );
    const files = decodeCloudInitFiles(userData);
    const content = (path: string) => files.get(path)?.content ?? "";
    expect(content("/etc/ssh/sshd_config.d/10-dokkr.conf")).toContain(
      "PasswordAuthentication no",
    );
    expect(content("/etc/ssh/sshd_config.d/10-dokkr.conf")).toContain(
      "PermitRootLogin prohibit-password",
    );
    expect(
      content("/etc/apt/apt.conf.d/52dokkr-unattended-upgrades"),
    ).toContain('Unattended-Upgrade::Automatic-Reboot "true";');
    // Docker and Caddy patches come from their own repositories, kept on one major version.
    expect(
      content("/etc/apt/apt.conf.d/52dokkr-unattended-upgrades"),
    ).toContain('"site=download.docker.com";\n  "site=dl.cloudsmith.io";');
    expect(content("/etc/apt/preferences.d/caddy")).toContain(
      "Pin: version 2.*",
    );
    expect(content("/etc/needrestart/conf.d/90-dokkr.conf")).toContain(
      "$nrconf{restart} = 'a';",
    );
    expect(content("/etc/fail2ban/jail.d/dokkr.local")).toContain(
      "[sshd]\nenabled = true",
    );
    expect(content("/etc/systemd/journald.conf.d/dokkr.conf")).toContain(
      "SystemMaxUse=500M",
    );
    expect(content("/etc/apt/preferences.d/docker")).toContain(
      "Pin: version 5:29.*",
    );
    expect(JSON.parse(content("/etc/docker/daemon.json"))).toMatchObject({
      "log-driver": "local",
      "log-opts": { "max-size": "10m", "max-file": "3" },
    });
    expect(content("/etc/dokkr/Caddyfile")).toContain("admin localhost:2019");
    expect(content("/etc/systemd/system/caddy.service.d/dokkr.conf")).toContain(
      "--resume",
    );
    expect(content("/etc/systemd/system/dokkr-agent.service")).toContain(
      "ExecStart=/usr/local/bin/dokkr-agent run",
    );
    expect(
      content("/etc/systemd/system/dokkr-metadata-guard.service"),
    ).toContain("-I DOCKER-USER -d 169.254.169.254 -j REJECT");

    const script = content("/usr/local/sbin/dokkr-setup");
    expect(files.get("/usr/local/sbin/dokkr-setup")?.permissions).toBe("0700");
    for (const line of [
      "ufw default deny incoming",
      "ufw allow 22/tcp",
      "ufw allow 80/tcp",
      "ufw allow 443",
      "passwd -l root",
      "fallocate -l 2048M /swapfile",
      "timedatectl set-timezone 'UTC'",
      "timedatectl set-ntp true",
      "apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin caddy",
      "https://download.docker.com/linux/ubuntu",
      "https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main",
      "docker network inspect dokkr >/dev/null 2>&1 || docker network create --driver bridge dokkr",
      `railpack-v${RAILPACK_VERSION}-x86_64-unknown-linux-musl.tar.gz`,
      `echo '${RAILPACK_SHA256}  /tmp/railpack.tgz' | sha256sum -c -`,
      `echo '${SHA}  /usr/local/bin/dokkr-agent.new' | sha256sum -c -`,
      "systemctl enable --now dokkr-agent.service",
      'echo "done setup',
    ]) {
      expect(script).toContain(line);
    }
    expect(script).not.toMatch(/ufw allow (?!22\/tcp|80\/tcp|443$)/m);
  });

  it("skips swap at 0 MB and takes a timezone", () => {
    const script =
      decodeCloudInitFiles(
        render({ swapMb: 0, timezone: "Europe/Tallinn" }),
      ).get("/usr/local/sbin/dokkr-setup")?.content ?? "";
    expect(script).not.toContain("swapfile");
    expect(script).toContain("timedatectl set-timezone 'Europe/Tallinn'");
  });

  it("refuses input that could break the user data", () => {
    expect(() => render({ agentSha256: "nope" })).toThrow(/sha256/);
    expect(() =>
      render({ sshKeys: ["ssh-ed25519 AAAA\nruncmd: [x]"] }),
    ).toThrow(/SSH/);
    expect(() => render({ timezone: "UTC; rm -rf /" })).toThrow(/timezone/);
    expect(() => render({ swapMb: -1 })).toThrow(/Swap/);
    expect(() => render({ agentBinaryUrl: "file:///etc/passwd" })).toThrow(
      /http/,
    );
  });
});
