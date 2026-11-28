import { describe, expect, it } from "vitest";

import {
  OWN_PGBACKREST_CONFIG,
  renderOwnPgbackrest,
  renderOwnPostgresConf,
} from "./own-postgres-config";

const input = {
  endpoint: "https://fsn1.your-objectstorage.com",
  region: "fsn1",
  bucket: "dokkr-control-plane-backups",
  accessKey: "AK",
  secretKey: "SK",
  cipherPass: "cipher-pass",
  pgDataPath: "/mnt/dokkr-data/postgresql/17/main",
  memoryGb: 8,
  cores: 4,
};

describe("Dokkr's own Postgres config", () => {
  it("backs up to Object Storage, encrypted, keeping four weekly fulls", () => {
    const config = renderOwnPgbackrest(input);
    expect(config).toContain("repo1-type=s3");
    expect(config).toContain("repo1-s3-endpoint=fsn1.your-objectstorage.com");
    expect(config).toContain("repo1-s3-bucket=dokkr-control-plane-backups");
    expect(config).toContain("repo1-cipher-type=aes-256-cbc");
    expect(config).toContain("repo1-retention-full-type=count");
    expect(config).toContain("repo1-retention-full=4");
    expect(config).toContain("archive-async=y");
    expect(config).toContain(
      "[dokkr]\npg1-path=/mnt/dokkr-data/postgresql/17/main",
    );
  });

  it("archives WAL through that config and listens on localhost only", () => {
    const conf = renderOwnPostgresConf({ ...input, archive: true });
    expect(conf).toContain("archive_mode = on");
    expect(conf).toContain(
      `archive_command = 'pgbackrest --config=${OWN_PGBACKREST_CONFIG} --stanza=dokkr archive-push %p'`,
    );
    expect(conf).toContain("ssl = off");
    expect(conf.trimEnd().endsWith("listen_addresses = 'localhost'")).toBe(
      true,
    );
    // Half of 8 GB for Postgres: shared_buffers is a quarter of that.
    expect(conf).toContain("shared_buffers = 1024MB");
  });

  it("does not archive before the repository exists", () => {
    const conf = renderOwnPostgresConf({ ...input, archive: false });
    expect(conf).toContain("archive_mode = off");
    expect(conf).toContain("archive_command = '/bin/true'");
  });

  it("refuses a plain-http endpoint", () => {
    expect(() =>
      renderOwnPgbackrest({
        ...input,
        endpoint: "http://fsn1.your-objectstorage.com",
      }),
    ).toThrow(/HTTPS/);
  });
});
