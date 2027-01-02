import { describe, expect, it } from "vitest";
import {
  decodeCloudInitFiles,
  MAX_USER_DATA_BYTES,
  renderCloudInit,
} from "~/features/databases/engines/postgres/cloud-init";

const SHA = "a".repeat(64);
const TOKEN = "odb_bootstrap-token-value";

function render(
  overrides: Partial<Parameters<typeof renderCloudInit>[0]> = {},
) {
  return renderCloudInit({
    role: "database",
    baseUrl: "https://dokkr.dev",
    bootstrapToken: TOKEN,
    agentSha256: SHA,
    pgVersion: "17",
    server: { memoryGb: 4, cores: 2 },
    volumeId: 4242,
    privateNetworkCidr: "10.0.0.0/16",
    publicAccess: false,
    allowedCidrs: [],
    ...overrides,
  });
}

describe("renderCloudInit", () => {
  const userData = render();
  const files = decodeCloudInitFiles(userData);
  const setup = files.get("/usr/local/sbin/dokkr-setup")?.content ?? "";

  it("is cloud-config under 32 KiB with every file in base64", () => {
    expect(userData.startsWith("#cloud-config\n")).toBe(true);
    expect(Buffer.byteLength(userData)).toBeLessThan(MAX_USER_DATA_BYTES);
    expect(userData).toContain("ssh_pwauth: false");
    expect(userData).not.toContain(TOKEN);
  });

  it("formats and mounts the Hetzner volume by UUID", () => {
    expect(setup).toContain("VOLUME='/dev/disk/by-id/scsi-0HC_Volume_4242'");
    expect(setup).toContain('blkid "$VOLUME" >/dev/null 2>&1 || mkfs.ext4');
    expect(setup).toContain(
      'echo "UUID=$UUID /var/lib/postgresql ext4 defaults,noatime,nofail,discard 0 2" >> /etc/fstab',
    );
    expect(setup.indexOf("step volume")).toBeLessThan(
      setup.indexOf("step packages"),
    );
  });

  it("installs PGDG Postgres and creates the cluster with checksums", () => {
    expect(setup).toContain(
      "/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y",
    );
    expect(setup).toContain("apt-get install -y -q postgresql-17\n");
    expect(setup).toContain("pg_createcluster 17 main -- --data-checksums");
  });

  it("hardens the server: no SSH, ufw with 5432 from the private range only, metadata guard", () => {
    expect(setup).toContain("systemctl mask ssh.socket ssh.service");
    expect(setup).toContain("ufw default deny incoming");
    expect(setup).toContain(
      "ufw allow from 10.0.0.0/16 to any port 5432 proto tcp",
    );
    expect(setup).not.toMatch(/ufw allow .*\b22\b/);
    expect(
      files.get("/etc/systemd/system/dokkr-metadata-guard.service")?.content,
    ).toContain("--uid-owner 0 -j REJECT");
    expect(files.get("/etc/dokkr/pg_hba.conf")?.content).toContain(
      "hostssl   all       all       10.0.0.0/16  scram-sha-256",
    );
  });

  it("installs the agent from Dokkr with a sha256 check and a one-time token", () => {
    expect(setup).toContain("'https://dokkr.dev/api/agent/binary'");
    expect(setup).toContain(
      `echo '${SHA}  /usr/local/bin/dokkr-agent.new' | sha256sum -c -`,
    );
    const agent = JSON.parse(
      files.get("/etc/dokkr/agent.json")?.content ?? "{}",
    ) as Record<string, unknown>;
    expect(agent).toMatchObject({
      bootstrapToken: TOKEN,
      mode: "database",
      pgVersion: "17",
      volumeDevice: "/dev/disk/by-id/scsi-0HC_Volume_4242",
    });
    expect(files.get("/etc/dokkr/agent.json")?.permissions).toBe("0600");
    expect(setup.indexOf("step agent")).toBeLessThan(
      setup.indexOf("step packages"),
    );
  });

  it("test-restore workers get no volume and no cluster", () => {
    const worker = render({
      role: "test-restore",
      volumeId: null,
      privateNetworkCidr: null,
    });
    const workerFiles = decodeCloudInitFiles(worker);
    const workerSetup =
      workerFiles.get("/usr/local/sbin/dokkr-setup")?.content ?? "";
    expect(workerSetup).not.toContain("pg_createcluster");
    expect(workerSetup).not.toContain("scsi-0HC_Volume");
    expect(
      JSON.parse(workerFiles.get("/etc/dokkr/agent.json")?.content ?? "{}"),
    ).toMatchObject({ mode: "test-restore" });
  });

  it("refuses inputs that could break the script", () => {
    expect(() => render({ agentSha256: "not-a-sha" })).toThrow();
    expect(() => render({ pgVersion: "17; reboot" })).toThrow();
    expect(() => render({ volumeId: null })).toThrow();
    const quoted = decodeCloudInitFiles(
      render({ baseUrl: "https://x.test/'$(reboot)'" }),
    ).get("/usr/local/sbin/dokkr-setup")?.content;
    expect(quoted).toContain(
      "curl -fsSL --retry 10 --retry-delay 5 'https://x.test/'\\''$(reboot)'\\''/api/agent/binary'",
    );
  });
});
