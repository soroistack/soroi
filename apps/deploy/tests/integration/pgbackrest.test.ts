import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
// Backup and restore against real pgBackRest, Postgres 17 and MinIO, with the configs Dokkr renders.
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
import {
  sentinelInsertStatement,
  sentinelSetupStatements,
} from "~/features/databases/engines/postgres/sql";
import { judgeTestRestore } from "~/features/databases/server/test-restore";
import { createS3Client } from "~/providers/object-storage/s3";

import type { AgentContext } from "../../agent/src/agent-context";
import { runCommand } from "../../agent/src/commands";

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

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

// Runs the agent's handlers inside a container. Stdin goes through a file, because docker exec here has no stdin.
function containerContext(
  container: StartedTestContainer,
  config: AgentContext["config"],
): AgentContext {
  let counter = 0;
  const files: AgentContext["files"] = {
    realPath: (path) => Promise.resolve(path),
    symlinks: () => Promise.resolve([]),
    read: async (path) => {
      const result = await container.exec(["cat", path]);
      return result.exitCode === 0 ? result.stdout : null;
    },
    write: async (path, content, mode) => {
      const encoded = Buffer.from(content, "utf8").toString("base64");
      const result = await container.exec([
        "sh",
        "-c",
        `mkdir -p "$(dirname ${shellQuote(path)})" && echo ${encoded} | base64 -d > ${shellQuote(path)} && chmod ${mode.toString(8)} ${shellQuote(path)}`,
      ]);
      if (result.exitCode !== 0)
        throw new Error(`Could not write ${path}: ${result.output}`);
    },
    remove: async (path) => {
      await container.exec(["rm", "-rf", path]);
    },
  };
  return {
    config,
    files,
    run: async (command, args, options = {}) => {
      let argv = [command, ...args];
      if (options.input !== undefined) {
        counter += 1;
        const path = `/tmp/dokkr-stdin-${counter}`;
        await files.write(path, options.input, 0o644);
        argv = ["sh", "-c", `${argv.map(shellQuote).join(" ")} < ${path}`];
      }
      const result = await container.exec(argv);
      return {
        code: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
      };
    },
    now: () => new Date(),
    sleep: (ms) =>
      new Promise((resolve) => setTimeout(resolve, Math.min(ms, 1000))),
    addresses: () => [],
    log: () => undefined,
  };
}

describe.skipIf(!hasDocker)("pgBackRest backup and restore (Docker)", () => {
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
  // What a restore server or test-restore worker gets: read-only use of the source repository.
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
  let worker: StartedTestContainer | null = null;
  let targetTime = "";
  let backupLabels: string[] = [];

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
    await worker?.stop();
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
      await psql(primary, sentinelSetupStatements().join(";\n"));
      await psql(primary, sentinelInsertStatement());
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
      await psql(primary, sentinelInsertStatement());
      await psql(primary, "SELECT pg_sleep(1.5)");
      targetTime = (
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
      await psql(primary, sentinelInsertStatement());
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
      backupLabels = timeline?.backups.map((backup) => backup.label) ?? [];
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

  it("restores into a fresh container through the agent: latest and point in time, checked with pg_amcheck", async () => {
    worker = await new GenericContainer(IMAGE)
      .withNetwork(requireNetwork())
      .withEntrypoint(["sleep"])
      .withCommand(["infinity"])
      .withResourcesQuota({ memory: 0.5 })
      .start();
    const ctx = containerContext(worker, {
      baseUrl: "https://dokkr.test",
      bootstrapToken: null,
      mode: "test-restore",
      pgVersion: "17",
      stanza: "main",
      privateNetworkCidr: null,
      volumeDevice: null,
    });
    const output = await runCommand(ctx, {
      type: "testRestore",
      sourceRepoConfig: sourceConfig,
      sourceStanza: "main",
      targets: [
        { name: "latest", target: { type: "latest" } },
        { name: "point-in-time", target: { type: "time", time: targetTime } },
      ],
    });
    if (output.kind !== "testRestore") throw new Error("Wrong output.");
    const [latest, pitr] = output.checks;
    expect(latest, latest?.error ?? "").toMatchObject({
      ok: true,
      amcheckOk: true,
    });
    expect(latest?.restoredBackup).toBe(backupLabels[1]);
    expect(latest?.tableCounts).toContainEqual({
      database: "postgres",
      table: "public.t",
      rows: 30,
    });
    expect(latest?.sentinel).toMatchObject({
      maxSeq: 3,
      gapless: true,
      checksumsOk: true,
    });

    // Exactly the rows written before T: the full backup plus WAL replay up to T.
    expect(pitr, pitr?.error ?? "").toMatchObject({
      ok: true,
      amcheckOk: true,
    });
    expect(pitr?.restoredBackup).toBe(backupLabels[0]);
    expect(pitr?.tableCounts).toContainEqual({
      database: "postgres",
      table: "public.t",
      rows: 20,
    });
    expect(pitr?.sentinel).toMatchObject({
      maxSeq: 2,
      gapless: true,
      checksumsOk: true,
    });

    expect(
      judgeTestRestore({
        checks: output.checks,
        error: null,
        targetTime: new Date(targetTime),
        expectedMinSentinelSeq: 3,
      }),
    ).toEqual({ passed: true, reason: null });
  });

  it("finds a corrupted repository object with pgbackrest verify", async () => {
    if (!worker) throw new Error("No worker container.");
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
    const ctx = containerContext(worker, {
      baseUrl: "https://dokkr.test",
      bootstrapToken: null,
      mode: "test-restore",
      pgVersion: "17",
      stanza: "main",
      privateNetworkCidr: null,
      volumeDevice: null,
    });
    await ctx.files.write("/etc/pgbackrest/verify.conf", sourceConfig, 0o644);
    const result = await exec(worker, [
      "pgbackrest",
      "--config=/etc/pgbackrest/verify.conf",
      "--stanza=main",
      "--log-level-console=info",
      "verify",
    ]);
    expect(
      result.exitCode !== 0 || /invalid|checksum|error/i.test(result.output),
      result.output,
    ).toBe(true);
  });

  it("purges a repository prefix, as the reaper does after retention", async () => {
    const prefix = `${retentionPath.slice(1)}/`;
    expect((await s3.listKeys(BUCKET, prefix)).length).toBeGreaterThan(0);
    expect(await s3.deletePrefix(BUCKET, prefix)).toBeGreaterThan(0);
    expect(await s3.listKeys(BUCKET, prefix)).toEqual([]);
    await expect(s3.deletePrefix(BUCKET, "/")).rejects.toThrow();
  });
});
