import { describe, expect, it } from "vitest";
import {
  archiveCommand,
  endpointForLocation,
  parsePgbackrestInfo,
  parseS3Endpoint,
  recoverableWindow,
  renderPgbackrestConfig,
  repositoryBytes,
  restoreArgs,
  toPgTimestamp,
} from "~/features/databases/engines/postgres/pgbackrest";

const repo = {
  endpoint: parseS3Endpoint("https://fsn1.your-objectstorage.com"),
  region: "fsn1",
  bucket: "dokkr-backups-fsn1",
  path: "/0b5c6f1e-1111-4222-8333-444455556666",
  accessKey: "AKIATEST",
  secretKey: "s3-secret-value",
  cipherPass: "cipher-pass-value",
  retention: { type: "time" as const, days: 14 },
};

describe("renderPgbackrestConfig", () => {
  const config = renderPgbackrestConfig({
    repo,
    stanza: "main",
    pgDataPath: "/var/lib/postgresql/17/main",
    processMax: 2,
    archiveAsync: true,
  });

  it("points the repository at the bucket and the database's own path", () => {
    const lines = config.split("\n");
    expect(lines).toContain("repo1-type=s3");
    expect(lines).toContain("repo1-s3-endpoint=fsn1.your-objectstorage.com");
    expect(lines).toContain("repo1-s3-region=fsn1");
    expect(lines).toContain("repo1-s3-bucket=dokkr-backups-fsn1");
    expect(lines).toContain("repo1-s3-uri-style=host");
    expect(lines).toContain(`repo1-path=${repo.path}`);
    expect(lines).toContain("repo1-cipher-type=aes-256-cbc");
    expect(lines).toContain("repo1-cipher-pass=cipher-pass-value");
    expect(lines).toContain("repo1-retention-full-type=time");
    expect(lines).toContain("repo1-retention-full=14");
    expect(lines).toContain("process-max=2");
    expect(lines).toContain("start-fast=y");
    expect(lines).toContain("archive-async=y");
    expect(lines).toContain("spool-path=/var/spool/pgbackrest");
    expect(lines).toContain("[main]");
    expect(lines).toContain("pg1-path=/var/lib/postgresql/17/main");
    expect(lines).not.toContain("repo1-storage-verify-tls=n");
  });

  it("supports MinIO: path style, a port and no TLS check", () => {
    const minio = renderPgbackrestConfig({
      repo: {
        ...repo,
        endpoint: parseS3Endpoint("https://minio:9000", {
          uriStyle: "path",
          verifyTls: false,
        }),
        retention: { type: "count", full: 1 },
      },
      stanza: "main",
      pgDataPath: "/data",
      processMax: 1,
      archiveAsync: false,
      logPath: null,
    }).split("\n");
    expect(minio).toContain("repo1-s3-endpoint=minio");
    expect(minio).toContain("repo1-storage-port=9000");
    expect(minio).toContain("repo1-s3-uri-style=path");
    expect(minio).toContain("repo1-storage-verify-tls=n");
    expect(minio).toContain("repo1-retention-full-type=count");
    expect(minio).toContain("repo1-retention-full=1");
    expect(minio).toContain("log-level-file=off");
    expect(minio.some((line) => line.startsWith("spool-path"))).toBe(false);
  });

  it("refuses values that would inject another option", () => {
    expect(() =>
      renderPgbackrestConfig({
        repo: { ...repo, cipherPass: "abc\nrepo1-cipher-type=none" },
        stanza: "main",
        pgDataPath: "/data",
        processMax: 1,
        archiveAsync: false,
      }),
    ).toThrow(/unsafe value/);
    expect(() =>
      renderPgbackrestConfig({
        repo,
        stanza: "Main;rm",
        pgDataPath: "/data",
        processMax: 1,
        archiveAsync: false,
      }),
    ).toThrow(/stanza/);
    expect(() => parseS3Endpoint("http://minio:9000")).toThrow(/HTTPS/);
  });

  describe("over SFTP", () => {
    const sftp = {
      type: "sftp" as const,
      host: "u123456-sub4.your-storagebox.de",
      port: 23,
      user: "u123456-sub4",
      privateKeyFile: "/etc/pgbackrest/repo-key",
      publicKeyFile: "/etc/pgbackrest/repo-key.pub",
      knownHostsFile: "/etc/pgbackrest/known_hosts",
      path: "/postgres",
      cipherPass: "cipher-pass-value",
      retention: { type: "time" as const, days: 14 },
    };
    const render = (override: Partial<typeof sftp> = {}) =>
      renderPgbackrestConfig({
        repo: { ...sftp, ...override },
        stanza: "main",
        pgDataPath: "/var/lib/postgresql/data",
        pgSocketPath: "/var/run/postgresql",
        processMax: 1,
        archiveAsync: false,
        logPath: null,
      });

    it("logs in with the key and checks the host key strictly against our own file", () => {
      const lines = render().split("\n");
      expect(lines).toEqual(
        expect.arrayContaining([
          "repo1-type=sftp",
          "repo1-sftp-host=u123456-sub4.your-storagebox.de",
          "repo1-sftp-host-port=23",
          "repo1-sftp-host-user=u123456-sub4",
          "repo1-sftp-private-key-file=/etc/pgbackrest/repo-key",
          "repo1-sftp-public-key-file=/etc/pgbackrest/repo-key.pub",
          "repo1-sftp-host-key-check-type=strict",
          "repo1-sftp-known-host=/etc/pgbackrest/known_hosts",
          "repo1-sftp-host-key-hash-type=sha256",
          "repo1-path=/postgres",
          "repo1-cipher-type=aes-256-cbc",
          "repo1-cipher-pass=cipher-pass-value",
          "repo1-retention-full=14",
          "repo1-bundle=y",
        ]),
      );
      expect(lines.some((line) => line.startsWith("repo1-s3"))).toBe(false);
      expect(lines.some((line) => line.includes("fingerprint"))).toBe(false);
    });

    it("refuses hosts, users and paths that could reach elsewhere", () => {
      expect(() => render({ host: "evil.example -oProxyCommand=x" })).toThrow(
        /SFTP host/,
      );
      expect(() => render({ user: "u1\nrepo1-type=posix" })).toThrow(
        /SFTP user/,
      );
      expect(() => render({ knownHostsFile: "known_hosts" })).toThrow(
        /absolute/,
      );
      expect(() => render({ path: "postgres" })).toThrow(/slash/);
    });
  });

  it("builds endpoints from the template", () => {
    expect(
      endpointForLocation("https://{location}.your-objectstorage.com", "nbg1"),
    ).toBe("https://nbg1.your-objectstorage.com");
    expect(() =>
      endpointForLocation("https://{location}.x", "../evil"),
    ).toThrow();
  });
});

describe("restore arguments", () => {
  it("restores to a point in time and promotes", () => {
    const args = restoreArgs({
      stanza: "main",
      configPath: "/etc/pgbackrest/restore-source.conf",
      pgDataPath: "/var/lib/postgresql/17/main",
      target: { type: "time", time: "2026-10-01T12:34:56.789Z" },
    });
    expect(args).toContain("--type=time");
    expect(args).toContain("--target=2026-10-01 12:34:56.789+00");
    expect(args).toContain("--target-action=promote");
    expect(args).toContain(
      '--recovery-option=restore_command=pgbackrest --config=/etc/pgbackrest/restore-source.conf --stanza=main archive-get %f "%p"',
    );
    expect(args.at(-1)).toBe("restore");
  });

  it("restores a backup set by label and refuses bad labels", () => {
    const args = restoreArgs({
      stanza: "main",
      configPath: "/c",
      pgDataPath: "/d",
      target: { type: "backup", label: "20261001-010000F_20261002-010000D" },
    });
    expect(args).toContain("--set=20261001-010000F_20261002-010000D");
    expect(args).toContain("--type=immediate");
    expect(() =>
      restoreArgs({
        stanza: "main",
        configPath: "/c",
        pgDataPath: "/d",
        target: { type: "backup", label: "x; rm -rf /" },
      }),
    ).toThrow(/label/);
  });

  it("formats timestamps and archive commands", () => {
    expect(toPgTimestamp("2026-01-02T03:04:05Z")).toBe(
      "2026-01-02 03:04:05.000+00",
    );
    expect(archiveCommand("main")).toBe(
      "pgbackrest --stanza=main archive-push %p",
    );
  });
});

// Shape of real `pgbackrest info --output=json` (2.5x). The integration test parses live output too.
const INFO = [
  {
    archive: [
      {
        database: { id: 1, "repo-key": 1 },
        id: "17-1",
        max: "000000010000000000000009",
        min: "000000010000000000000001",
      },
    ],
    backup: [
      {
        archive: {
          start: "000000010000000000000003",
          stop: "000000010000000000000003",
        },
        backrest: { format: 5, version: "2.54.0" },
        database: { id: 1, "repo-key": 1 },
        error: false,
        info: {
          delta: 30_000_000,
          repository: { delta: 4_000_000, size: 4_000_000 },
          size: 30_000_000,
        },
        label: "20261001-010000F",
        lsn: { start: "0/3000028", stop: "0/3000100" },
        prior: null,
        reference: null,
        timestamp: { start: 1_790_000_000, stop: 1_790_000_060 },
        type: "full",
      },
      {
        archive: {
          start: "000000010000000000000006",
          stop: "000000010000000000000006",
        },
        backrest: { format: 5, version: "2.54.0" },
        database: { id: 1, "repo-key": 1 },
        error: false,
        info: {
          delta: 1_000_000,
          repository: { delta: 200_000, size: 4_100_000 },
          size: 31_000_000,
        },
        label: "20261001-010000F_20261002-010000D",
        prior: "20261001-010000F",
        reference: ["20261001-010000F"],
        timestamp: { start: 1_790_086_400, stop: 1_790_086_430 },
        type: "diff",
      },
    ],
    cipher: "aes-256-cbc",
    db: [
      {
        id: 1,
        "repo-key": 1,
        "system-id": 7_300_000_000_000_000_000,
        version: "17",
      },
    ],
    name: "main",
    repo: [
      { cipher: "aes-256-cbc", key: 1, status: { code: 0, message: "ok" } },
    ],
    status: { code: 0, lock: { backup: { held: false } }, message: "ok" },
  },
];

describe("parsePgbackrestInfo", () => {
  it("reads backups, WAL range and status", () => {
    const timeline = parsePgbackrestInfo(INFO);
    expect(timeline?.status).toEqual({ code: 0, message: "ok" });
    expect(timeline?.cipher).toBe("aes-256-cbc");
    expect(timeline?.pgVersion).toBe("17");
    expect(timeline?.walMin).toBe("000000010000000000000001");
    expect(timeline?.walMax).toBe("000000010000000000000009");
    expect(
      timeline?.backups.map((backup) => [backup.label, backup.type]),
    ).toEqual([
      ["20261001-010000F", "full"],
      ["20261001-010000F_20261002-010000D", "diff"],
    ]);
    expect(timeline?.backups[0]?.stoppedAt).toBe(
      new Date(1_790_000_060_000).toISOString(),
    );
    expect(timeline?.backups[1]?.prior).toBe("20261001-010000F");
    expect(repositoryBytes(timeline ?? null)).toBe(4_200_000);
  });

  it("returns null for other JSON or a missing stanza", () => {
    expect(parsePgbackrestInfo({ not: "info" })).toBeNull();
    expect(parsePgbackrestInfo(INFO, "other")).toBeNull();
  });

  it("computes the recoverable window", () => {
    const timeline = parsePgbackrestInfo(INFO);
    const firstStop = new Date(1_790_000_060_000).toISOString();
    const lastStop = new Date(1_790_086_430_000).toISOString();
    expect(recoverableWindow(timeline, null)).toEqual({
      earliest: firstStop,
      latest: lastStop,
    });
    const archived = new Date(1_790_090_000_000).toISOString();
    expect(recoverableWindow(timeline, archived)).toEqual({
      earliest: firstStop,
      latest: archived,
    });
    expect(recoverableWindow(null, archived)).toBeNull();
  });
});
