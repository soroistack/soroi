import { describe, expect, it } from "vitest";
import {
  imageRecipe,
  parseNetworkSubnets,
  parsePostgresMetricsRow,
  postgresImage,
  renderRestorePgHba,
  renderRestorePostgresConf,
  renderSharedPgHba,
  renderSharedPostgresConf,
} from "~/features/app-databases/engine/shared-postgres";

describe("shared Postgres config", () => {
  it("tunes for the memory limit and archives with the mounted pgBackRest config", () => {
    const conf = renderSharedPostgresConf({
      memoryMb: 512,
      cores: 2,
      archive: true,
    });
    expect(conf).toContain("shared_buffers = 128MB");
    expect(conf).toContain("password_encryption = 'scram-sha-256'");
    expect(conf).toContain("ssl = off");
    expect(conf).not.toContain("ssl_cert_file");
    expect(conf).toContain("archive_mode = on");
    expect(conf).toContain(
      "archive_command = 'pgbackrest --config=/etc/pgbackrest/pgbackrest.conf --stanza=main archive-push %p'",
    );
    expect(conf).toContain("hba_file = '/etc/dokkr-postgres/pg_hba.conf'");
    expect(conf.trim().endsWith("listen_addresses = '*'")).toBe(true);
    expect(conf).toContain("max_wal_size = 1GB");
  });

  it("does not archive without backup storage", () => {
    const conf = renderSharedPostgresConf({
      memoryMb: 256,
      cores: 1,
      archive: false,
    });
    expect(conf).toContain("archive_mode = off");
    expect(conf).toContain("archive_command = '/bin/true'");
  });

  it("never archives from the restored copy, which listens on its socket only", () => {
    const conf = renderRestorePostgresConf({ memoryMb: 256, cores: 2 });
    expect(conf).toContain("archive_mode = off");
    expect(conf.trim().endsWith("listen_addresses = ''")).toBe(true);
    expect(renderRestorePgHba()).toMatch(/host\s+all\s+all\s+all\s+reject/);
  });

  it("allows only the dokkr network with a password, and the superuser only over the socket", () => {
    const hba = renderSharedPgHba(["172.18.0.0/16", "fd00:1::/64"]);
    const lines = hba
      .split("\n")
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split(/\s+/));
    expect(lines).toEqual([
      ["local", "all", "postgres", "peer"],
      ["local", "all", "all", "scram-sha-256"],
      ["host", "all", "postgres", "all", "reject"],
      ["host", "all", "all", "172.18.0.0/16", "scram-sha-256"],
      ["host", "all", "all", "fd00:1::/64", "scram-sha-256"],
      ["host", "all", "all", "all", "reject"],
    ]);
    expect(() => renderSharedPgHba([])).toThrow();
    expect(() => renderSharedPgHba(["0.0.0.0/0 trust\nhost"])).toThrow();
  });

  it("parses the dokkr network's subnets", () => {
    expect(
      parseNetworkSubnets(
        '[{"Subnet":"172.18.0.0/16","Gateway":"172.18.0.1"},{"Subnet":"bad"}]\n',
      ),
    ).toEqual(["172.18.0.0/16"]);
    expect(parseNetworkSubnets("null")).toEqual([]);
  });

  it("builds pgBackRest into the official image of the version", () => {
    expect(postgresImage("17")).toBe("dokkr/postgres:17");
    expect(imageRecipe("16")).toMatch(/^FROM postgres:16-bookworm\n/);
    expect(imageRecipe("17")).toContain(
      "apt-get install -y --no-install-recommends pgbackrest",
    );
    expect(() => postgresImage("17; rm -rf /")).toThrow();
  });

  it("parses the metrics row and rejects anything else", () => {
    expect(
      parsePostgresMetricsRow(
        JSON.stringify({
          version: "17.2",
          maxConnections: 100,
          connections: 3,
          databases: [{ name: "shop", sizeBytes: 8_000_000, connections: 2 }],
          lastArchivedAt: "2026-10-30T11:58:00.000Z",
          lastFailedArchiveAt: null,
        }),
      ),
    ).toMatchObject({ version: "17.2", databases: [{ name: "shop" }] });
    expect(parsePostgresMetricsRow("ERROR: nope")).toBeNull();
    expect(parsePostgresMetricsRow('{"version":1}')).toBeNull();
  });
});
