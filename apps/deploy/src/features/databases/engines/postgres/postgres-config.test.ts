import { describe, expect, it } from "vitest";
import {
  listenAddresses,
  memorySettings,
  renderListenConf,
  renderPgHba,
  renderPostgresConf,
  ufwRuleArgs,
} from "~/features/databases/engines/postgres/postgres-config";

describe("postgresql.conf", () => {
  it("derives memory settings from RAM", () => {
    expect(memorySettings(4)).toMatchObject({
      sharedBuffers: "1024MB",
      effectiveCacheSize: "3072MB",
      maxConnections: 100,
    });
    expect(memorySettings(16)).toMatchObject({
      sharedBuffers: "4096MB",
      maintenanceWorkMem: "1024MB",
      maxConnections: 300,
    });
    expect(memorySettings(64).maintenanceWorkMem).toBe("2048MB");
  });

  it("turns on TLS, SCRAM and WAL archiving to pgBackRest", () => {
    const conf = renderPostgresConf({
      memoryGb: 8,
      cores: 4,
      stanza: "main",
      archive: true,
    }).split("\n");
    expect(conf).toContain("ssl = on");
    expect(conf).toContain("password_encryption = 'scram-sha-256'");
    expect(conf).toContain("archive_mode = on");
    expect(conf).toContain(
      "archive_command = 'pgbackrest --stanza=main archive-push %p'",
    );
    expect(conf).toContain("archive_timeout = 300");
    expect(conf.some((line) => line.startsWith("listen_addresses"))).toBe(
      false,
    );
  });

  it("never archives on test-restore copies", () => {
    const conf = renderPostgresConf({
      memoryGb: 4,
      cores: 2,
      stanza: "main",
      archive: false,
    });
    expect(conf).toContain("archive_mode = off");
    expect(conf).not.toContain("archive-push");
  });
});

describe("pg_hba.conf", () => {
  it("allows TLS + SCRAM from the private network only, and rejects the rest", () => {
    const hba = renderPgHba({
      privateNetworkCidr: "10.0.0.0/16",
      publicAccess: false,
      allowedCidrs: ["203.0.113.0/24"],
    });
    const lines = hba
      .split("\n")
      .filter((line) => line && !line.startsWith("#"));
    expect(lines[0]).toMatch(/^local\s+all\s+postgres\s+peer$/);
    expect(lines.filter((line) => line.startsWith("hostssl"))).toEqual([
      "hostssl   all       all       10.0.0.0/16  scram-sha-256",
    ]);
    expect(hba).not.toContain("203.0.113.0/24");
    expect(lines.at(-1)).toMatch(/^host\s+all\s+all\s+::\/0\s+reject$/);
    // The superuser reject comes before any hostssl line.
    expect(
      lines.findIndex((line) => /postgres\s+0\.0\.0\.0\/0\s+reject/.test(line)),
    ).toBeLessThan(lines.findIndex((line) => line.startsWith("hostssl")));
    expect(lines.some((line) => /\b(trust|md5|password)\b/.test(line))).toBe(
      false,
    );
  });

  it("adds allowlisted ranges with public access, and refuses bad CIDRs", () => {
    const hba = renderPgHba({
      privateNetworkCidr: "10.0.0.0/16",
      publicAccess: true,
      allowedCidrs: ["203.0.113.0/24"],
    });
    expect(hba).toContain(
      "hostssl   all       all       203.0.113.0/24  scram-sha-256",
    );
    expect(() =>
      renderPgHba({
        privateNetworkCidr: null,
        publicAccess: true,
        allowedCidrs: ["0.0.0.0/0 trust\nlocal"],
      }),
    ).toThrow();
  });
});

describe("listen addresses and ufw", () => {
  const addresses = [
    { address: "127.0.0.1", family: "IPv4" as const, internal: true },
    { address: "203.0.113.10", family: "IPv4" as const, internal: false },
    { address: "10.0.0.2", family: "IPv4" as const, internal: false },
    { address: "fe80::1", family: "IPv6" as const, internal: false },
    { address: "2001:db8::1", family: "IPv6" as const, internal: false },
  ];

  it("listens on the private IP, and on public IPs only with public access", () => {
    expect(
      listenAddresses({
        addresses,
        privateNetworkCidr: "10.0.0.0/16",
        publicAccess: false,
      }),
    ).toEqual(["localhost", "10.0.0.2"]);
    expect(
      listenAddresses({
        addresses,
        privateNetworkCidr: "10.0.0.0/16",
        publicAccess: true,
      }),
    ).toEqual(["localhost", "203.0.113.10", "10.0.0.2", "2001:db8::1"]);
    expect(renderListenConf(["localhost", "10.0.0.2"])).toContain(
      "listen_addresses = 'localhost,10.0.0.2'",
    );
    expect(() => renderListenConf(["10.0.0.2' ; x"])).toThrow();
  });

  it("opens 5432 to the private range and allowlist only", () => {
    expect(
      ufwRuleArgs({
        privateNetworkCidr: "10.0.0.0/16",
        publicAccess: false,
        allowedCidrs: ["1.2.3.4/32"],
        port: 5432,
      }),
    ).toEqual([
      [
        "allow",
        "from",
        "10.0.0.0/16",
        "to",
        "any",
        "port",
        "5432",
        "proto",
        "tcp",
      ],
    ]);
    expect(
      ufwRuleArgs({
        privateNetworkCidr: "10.0.0.0/16",
        publicAccess: true,
        allowedCidrs: ["1.2.3.4/32"],
        port: 5432,
      }),
    ).toHaveLength(2);
  });
});
