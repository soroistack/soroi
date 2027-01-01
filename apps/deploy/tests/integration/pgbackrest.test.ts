import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
// Backups against real pgBackRest, Postgres 17 and MinIO, with the configs Dokkr renders.
// Needs Docker. Without it the suite is skipped with a message.
import type { StartedNetwork, StartedTestContainer } from "testcontainers";
import { GenericContainer, Network, Wait } from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  parsePgbackrestInfo,
  parseS3Endpoint,
  recoverableWindow,
  renderPgbackrestConfig,
} from "~/features/databases/engines/postgres/pgbackrest";
import { renderPostgresConf } from "~/features/databases/engines/postgres/postgres-config";
import { createS3Client } from "~/providers/object-storage/s3";

const IMAGE = "dokkr-pgbackrest-test:17";
const MINIO_IMAGE = "minio/minio:RELEASE.2025-04-22T22-12-26Z";
const MINIO_USER = "dokkr-test";
const MINIO_PASSWORD = "dokkr-test-password";
const BUCKET = "dokkr-backups";
const REGION = "fsn1";
const MARKER = "dokkr-plaintext-marker";

function dockerAvailable() {
  return (
    Boolean(process.env.DOCKER_HOST) ||
    existsSync("/var/run/docker.sock") ||
    existsSync(`/run/user/${process.getuid?.() ?? 0}/docker.sock`)
  );
}

const hasDocker = dockerAvailable();
if (!hasDocker) {
  console.warn(
    "Skipping the pgBackRest integration tests: Docker is not available (no DOCKER_HOST or docker.sock).",
  );
}

describe.skipIf(!hasDocker)("pgBackRest backup (Docker)", () => {
  const repoPath = `/db-${randomUUID()}`;
  const retentionPath = `/retention-${randomUUID()}`;
  const cipherPass = randomBytes(32).toString("base64url");
  const endpoint = parseS3Endpoint("https://minio:9000", {
    uriStyle: "path",
    verifyTls: false,
  });
  const repo = {
    endpoint,
    region: REGION,
    bucket: BUCKET,
    path: repoPath,
    accessKey: MINIO_USER,
    secretKey: MINIO_PASSWORD,
    cipherPass,
    retention: { type: "count" as const, full: 2 },
  };
  const mainConfig = renderPgbackrestConfig({
    repo,
    stanza: "main",
    pgDataPath: "/var/lib/postgresql/data",
    processMax: 1,
    archiveAsync: true,
  });
  const retentionConfig = renderPgbackrestConfig({
    repo: {
      ...repo,
      path: retentionPath,
      retention: { type: "count", full: 1 },
    },
    stanza: "main",
    pgDataPath: "/var/lib/postgresql/data",
    processMax: 1,
    archiveAsync: false,
    logPath: null,
  });
  const sourceConfig = renderPgbackrestConfig({
    repo,
    stanza: "main",
    pgDataPath: "/var/lib/postgresql/data",
    processMax: 1,
    archiveAsync: false,
    logPath: null,
  });

  let network: StartedNetwork | undefined;
  let minio: StartedTestContainer | undefined;
  let s3: ReturnType<typeof createS3Client>;

  function requireNetwork() {
    if (!network) throw new Error("The Docker network did not start.");
    return network;
  }

  async function exec(
    container: StartedTestContainer,
    argv: string[],
    user = "postgres",
  ) {
    const result = await container.exec(argv, { user });
    return result;
  }

  async function execOk(
    container: StartedTestContainer,
    argv: string[],
    user = "postgres",
  ) {
    const result = await exec(container, argv, user);
    if (result.exitCode !== 0)
      throw new Error(`${argv.join(" ")} failed: ${result.output}`);
    return result.stdout;
  }

  function psql(container: StartedTestContainer, sql: string) {
    return execOk(container, [
      "psql",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-d",
      "postgres",
      "-c",
      sql,
    ]);
  }

  beforeAll(async () => {
    const certDir = mkdtempSync(join(tmpdir(), "dokkr-minio-"));
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-nodes",
        "-newkey",
        "rsa:2048",
        "-days",
        "2",
        "-subj",
        "/CN=minio",
        "-addext",
        "subjectAltName=DNS:minio,DNS:localhost,IP:127.0.0.1",
        "-keyout",
        join(certDir, "private.key"),
        "-out",
        join(certDir, "public.crt"),
      ],
      { stdio: "ignore" },
    );

    const startedNetwork = await new Network().start();
    network = startedNetwork;
    // Docker's layer cache makes later builds instant. The image stays after the run.
    await GenericContainer.fromDockerfile(
      fileURLToPath(new URL("./docker/postgres-pgbackrest", import.meta.url)),
    ).build(IMAGE, {
      deleteOnExit: false,
    });
    const startedMinio = await new GenericContainer(MINIO_IMAGE)
      .withNetwork(startedNetwork)
      .withNetworkAliases("minio")
      .withEnvironment({
        MINIO_ROOT_USER: MINIO_USER,
        MINIO_ROOT_PASSWORD: MINIO_PASSWORD,
        MINIO_SITE_REGION: REGION,
      })
      .withCopyContentToContainer([
        {
          content: readFileSync(join(certDir, "public.crt")),
          target: "/root/.minio/certs/public.crt",
        },
        {
          content: readFileSync(join(certDir, "private.key")),
          target: "/root/.minio/certs/private.key",
        },
      ])
      .withCommand(["server", "/data"])
      .withExposedPorts(9000)
      .withResourcesQuota({ memory: 0.25 })
      .withWaitStrategy(Wait.forLogMessage(/API:/))
      .start();
    minio = startedMinio;
    s3 = createS3Client({
      endpoint: `https://${startedMinio.getHost()}:${startedMinio.getMappedPort(9000)}`,
      region: REGION,
      accessKey: MINIO_USER,
      secretKey: MINIO_PASSWORD,
      uriStyle: "path",
      verifyTls: false,
    });
    await s3.createBucket(BUCKET);
  });

  afterAll(async () => {
    await minio?.stop();
    await network?.stop();
  });

  it("backs up a primary with Dokkr's configs: stanza, full, WAL archive, diff", async () => {
    const primary = await new GenericContainer(IMAGE)
      .withNetwork(requireNetwork())
      .withEnvironment({ POSTGRES_PASSWORD: "test" })
      .withCopyContentToContainer([
        {
          content: renderPostgresConf({
            memoryGb: 0.5,
            cores: 1,
            stanza: "main",
            archive: true,
          }),
          target: "/etc/dokkr/dokkr.conf",
          mode: 0o644,
        },
        {
          content: mainConfig,
          target: "/etc/pgbackrest/pgbackrest.conf",
          mode: 0o644,
        },
        {
          content: retentionConfig,
          target: "/etc/pgbackrest/retention.conf",
          mode: 0o644,
        },
      ])
      .withResourcesQuota({ memory: 0.5 })
      .withWaitStrategy(
        Wait.forLogMessage(/database system is ready to accept connections/, 2),
      )
      .start();
    try {
      expect(await psql(primary, "SHOW archive_command")).toContain(
        "pgbackrest --stanza=main archive-push %p",
      );
      expect((await psql(primary, "SHOW ssl")).trim()).toBe("on");
      await execOk(primary, ["pgbackrest", "--stanza=main", "stanza-create"]);

      await psql(
        primary,
        `CREATE TABLE t (id int PRIMARY KEY, note text NOT NULL)`,
      );
      await psql(
        primary,
        `INSERT INTO t SELECT i, '${MARKER}' FROM generate_series(1, 10) i`,
      );
      await execOk(primary, [
        "pgbackrest",
        "--stanza=main",
        "--type=full",
        "backup",
      ]);

      await psql(
        primary,
        `INSERT INTO t SELECT i, '${MARKER}' FROM generate_series(11, 20) i`,
      );
      await psql(primary, "SELECT pg_sleep(1.5)");
      const targetTime = (
        await psql(
          primary,
          `SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
        )
      ).trim();
      await psql(primary, "SELECT pg_sleep(1.5)");
      await psql(
        primary,
        `INSERT INTO t SELECT i, '${MARKER}' FROM generate_series(21, 30) i`,
      );
      await execOk(primary, [
        "pgbackrest",
        "--stanza=main",
        "--type=diff",
        "backup",
      ]);

      // The parser reads real `info --output=json`.
      const info = JSON.parse(
        await execOk(primary, [
          "pgbackrest",
          "--stanza=main",
          "--output=json",
          "info",
        ]),
      ) as unknown;
      const timeline = parsePgbackrestInfo(info);
      expect(timeline?.status.code).toBe(0);
      expect(timeline?.cipher).toBe("aes-256-cbc");
      expect(timeline?.pgVersion).toBe("17");
      expect(timeline?.backups.map((backup) => backup.type)).toEqual([
        "full",
        "diff",
      ]);
      expect(timeline?.walMin).toMatch(/^[0-9A-F]{24}$/);
      const window = recoverableWindow(timeline ?? null, null);
      expect(window?.earliest && window.earliest < targetTime).toBe(true);

      // Retention: a repository that keeps one full backup expires the older one.
      await execOk(primary, [
        "pgbackrest",
        "--config=/etc/pgbackrest/retention.conf",
        "--stanza=main",
        "stanza-create",
      ]);
      for (let round = 0; round < 2; round += 1) {
        await execOk(primary, [
          "pgbackrest",
          "--config=/etc/pgbackrest/retention.conf",
          "--stanza=main",
          "--type=full",
          "--archive-check=n",
          "backup",
        ]);
      }
      const retained = parsePgbackrestInfo(
        JSON.parse(
          await execOk(primary, [
            "pgbackrest",
            "--config=/etc/pgbackrest/retention.conf",
            "--stanza=main",
            "--output=json",
            "info",
          ]),
        ) as unknown,
      );
      expect(retained?.backups).toHaveLength(1);
    } finally {
      await primary.stop();
    }
  });

  it("encrypts the repository: objects in the bucket are not plain text", async () => {
    const keys = await s3.listKeys(BUCKET, `${repoPath.slice(1)}/`);
    expect(keys.some((key) => key.endsWith("backup/main/backup.info"))).toBe(
      true,
    );
    for (const key of keys.filter((entry) => entry.endsWith(".info"))) {
      const bytes = await s3.getObject(BUCKET, key);
      expect(bytes.subarray(0, 8).toString("latin1")).toBe("Salted__");
      expect(bytes.includes("[backrest]")).toBe(false);
    }
    for (const key of keys) {
      expect((await s3.getObject(BUCKET, key)).includes(MARKER)).toBe(false);
    }
  });

  it("finds a corrupted repository object with pgbackrest verify", async () => {
    const keys = await s3.listKeys(
      BUCKET,
      `${repoPath.slice(1)}/archive/main/`,
    );
    const segment = keys.find((key) => /\/[0-9A-F]{24}-[0-9a-f]{40}/.test(key));
    if (!segment) throw new Error("No archived WAL segment found.");
    await s3.putObject(
      BUCKET,
      segment,
      Buffer.from("this is not an encrypted WAL segment"),
    );
    const verifier = await new GenericContainer(IMAGE)
      .withNetwork(requireNetwork())
      .withEntrypoint(["sleep"])
      .withCommand(["infinity"])
      .withCopyContentToContainer([
        {
          content: sourceConfig,
          target: "/etc/pgbackrest/verify.conf",
          mode: 0o644,
        },
      ])
      .withResourcesQuota({ memory: 0.5 })
      .start();
    const result = await exec(verifier, [
      "pgbackrest",
      "--config=/etc/pgbackrest/verify.conf",
      "--stanza=main",
      "--log-level-console=info",
      "verify",
    ]);
    await verifier.stop();
    expect(
      result.exitCode !== 0 || /invalid|checksum|error/i.test(result.output),
      result.output,
    ).toBe(true);
  });
});
