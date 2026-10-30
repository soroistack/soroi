import { describe, expect, it } from "vitest";
import {
  decodeCloudInitFiles,
  MAX_USER_DATA_BYTES,
  renderCloudInit,
} from "~/features/databases/engines/postgres/cloud-init";
import {
  parseS3Endpoint,
  renderPgbackrestConfig,
} from "~/features/databases/engines/postgres/pgbackrest";

const SHA = "a".repeat(64);
const SECRETS = {
  s3: "s3-secret-xyz",
  cipher: "cipher-pass-xyz",
  token: "odb_bootstrap-token-value",
};

const pgbackrestConfig = renderPgbackrestConfig({
  repo: {
    endpoint: parseS3Endpoint("https://fsn1.your-objectstorage.com"),
    region: "fsn1",
    bucket: "orbit-backups-fsn1",
    path: "/db-1",
    accessKey: "AK",
    secretKey: SECRETS.s3,
    cipherPass: SECRETS.cipher,
    retention: { type: "time", days: 14 },
  },
  stanza: "main",
  pgDataPath: "/var/lib/postgresql/17/main",
  processMax: 1,
  archiveAsync: true,
});

function render(
  overrides: Partial<Parameters<typeof renderCloudInit>[0]> = {},
) {
  return renderCloudInit({
    role: "database",
    baseUrl: "https://orbit.kaarel.dev",
    bootstrapToken: SECRETS.token,
    agentSha256: SHA,
    pgVersion: "17",
    stanza: "main",
    server: { memoryGb: 4, cores: 2 },
    volumeId: 4242,
    privateNetworkCidr: "10.0.0.0/16",
    publicAccess: false,
    allowedCidrs: [],
    pgbackrestConfig,
    ...overrides,
  });
}

describe("renderCloudInit", () => {
  const userData = render();
  const files = decodeCloudInitFiles(userData);
  const setup = files.get("/usr/local/sbin/orbit-setup")?.content ?? "";

  it("is cloud-config under 32 KiB with every file in base64", () => {
    expect(userData.startsWith("#cloud-config\n")).toBe(true);
    expect(Buffer.byteLength(userData)).toBeLessThan(MAX_USER_DATA_BYTES);
    expect(userData).toContain("ssh_pwauth: false");
    // Secrets never appear as plain text in the YAML.
    for (const secret of Object.values(SECRETS))
      expect(userData).not.toContain(secret);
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

  it("installs PGDG Postgres and pgBackRest and creates the cluster with checksums", () => {
    expect(setup).toContain(
      "/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y",
    );
    expect(setup).toContain("apt-get install -y -q postgresql-17 pgbackrest");
    expect(setup).toContain("pg_createcluster 17 main -- --data-checksums");
    expect(setup).toContain(
      "runuser -u postgres -- pgbackrest --stanza=main stanza-create",
    );
    expect(setup).toContain(
      "systemctl enable --now orbit-backup-full.timer orbit-backup-diff.timer",
    );
  });

  it("hardens the server: no SSH, ufw with 5432 from the private range only, metadata guard", () => {
    expect(setup).toContain("systemctl mask ssh.socket ssh.service");
    expect(setup).toContain("ufw default deny incoming");
    expect(setup).toContain(
      "ufw allow from 10.0.0.0/16 to any port 5432 proto tcp",
    );
    expect(setup).not.toMatch(/ufw allow .*\b22\b/);
    expect(
      files.get("/etc/systemd/system/orbit-metadata-guard.service")?.content,
    ).toContain("--uid-owner 0 -j REJECT");
    expect(files.get("/etc/orbit/pg_hba.conf")?.content).toContain(
      "hostssl   all       all       10.0.0.0/16  scram-sha-256",
    );
  });

  it("installs the agent from Orbit with a sha256 check and a one-time token", () => {
    expect(setup).toContain("'https://orbit.kaarel.dev/api/agent/binary'");
    expect(setup).toContain(
      `echo '${SHA}  /usr/local/bin/orbit-agent.new' | sha256sum -c -`,
    );
    const agent = JSON.parse(
      files.get("/etc/orbit/agent.json")?.content ?? "{}",
    ) as Record<string, unknown>;
    expect(agent).toMatchObject({
      bootstrapToken: SECRETS.token,
      mode: "database",
      pgVersion: "17",
      volumeDevice: "/dev/disk/by-id/scsi-0HC_Volume_4242",
    });
    expect(files.get("/etc/orbit/agent.json")?.permissions).toBe("0600");
    expect(files.get("/etc/orbit/pgbackrest.conf")?.permissions).toBe("0600");
    expect(setup.indexOf("step agent")).toBeLessThan(
      setup.indexOf("step packages"),
    );
  });

  it("schedules weekly full and daily differential backups", () => {
    expect(
      files.get("/etc/systemd/system/orbit-backup-full.timer")?.content,
    ).toContain("OnCalendar=Sun");
    expect(
      files.get("/etc/systemd/system/orbit-backup-diff.timer")?.content,
    ).toContain("OnCalendar=Mon..Sat");
    expect(
      files.get("/etc/systemd/system/orbit-backup@.service")?.content,
    ).toContain("--type=%i backup");
  });

  it("restore servers create their stanza only after the restore", () => {
    const restore =
      decodeCloudInitFiles(render({ role: "restore" })).get(
        "/usr/local/sbin/orbit-setup",
      )?.content ?? "";
    expect(restore).not.toContain("stanza-create");
    expect(restore).toContain("pg_createcluster");
  });

  it("test-restore workers get no volume, cluster or backup keys", () => {
    const worker = render({
      role: "test-restore",
      volumeId: null,
      pgbackrestConfig: null,
      privateNetworkCidr: null,
    });
    const workerFiles = decodeCloudInitFiles(worker);
    expect(workerFiles.has("/etc/orbit/pgbackrest.conf")).toBe(false);
    const workerSetup =
      workerFiles.get("/usr/local/sbin/orbit-setup")?.content ?? "";
    expect(workerSetup).not.toContain("pg_createcluster");
    expect(workerSetup).not.toContain("scsi-0HC_Volume");
    expect(
      JSON.parse(workerFiles.get("/etc/orbit/agent.json")?.content ?? "{}"),
    ).toMatchObject({ mode: "test-restore" });
  });

  it("refuses inputs that could break the script", () => {
    expect(() => render({ agentSha256: "not-a-sha" })).toThrow();
    expect(() => render({ pgVersion: "17; reboot" })).toThrow();
    expect(() => render({ pgbackrestConfig: null })).toThrow();
    const quoted = decodeCloudInitFiles(
      render({ baseUrl: "https://x.test/'$(reboot)'" }),
    ).get("/usr/local/sbin/orbit-setup")?.content;
    expect(quoted).toContain(
      "curl -fsSL --retry 10 --retry-delay 5 'https://x.test/'\\''$(reboot)'\\''/api/agent/binary'",
    );
  });
});
