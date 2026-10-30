import type { HostCommand } from "~/features/apps/host-protocol";
import { describe, expect, it } from "vitest";
import { hostCommandSchema } from "~/features/apps/host-protocol";

import type { ProcessResult } from "../../run-process";
import type { HostCall } from "../host-test-context";
import { createCommandQueue } from "../../agent-loop";
import { hostLaneOf } from "../host-commands";
import { createHostTestContext } from "../host-test-context";
import {
  createAppDatabase,
  dropAppDatabase,
  rotateAppDatabasePassword,
} from "./app-database-commands";
import { ensurePostgres } from "./postgres-instance";
import { createPostgresMetricsCollector } from "./postgres-metrics";
import {
  copyDatabaseFromRestore,
  dropPostgresRestore,
  restorePostgresCopy,
} from "./restore-copy";

const ID = "11111111-1111-4111-8111-111111111111";
const PASSWORD = "S3cretAppPassw0rd-abcdefghijklmnop";
const BACKUP = {
  endpointHost: "fsn1.your-objectstorage.com",
  endpointPort: null,
  uriStyle: "host" as const,
  verifyTls: true,
  region: "fsn1",
  bucket: "orbit-backups-fsn1",
  path: `/${ID}/postgres`,
  accessKey: "ACCESSKEY0123456789",
  secretKey: "SecretKeyValue0123456789abcdefghij",
  cipherPass: "CipherPassValue0123456789abcdefghij",
  retentionDays: 14,
};
const SECRETS = [
  PASSWORD,
  BACKUP.accessKey,
  BACKUP.secretKey,
  BACKUP.cipherPass,
];

function parse<T extends HostCommand["type"]>(
  command: { type: T } & Record<string, unknown>,
) {
  return hostCommandSchema.parse(command) as Extract<HostCommand, { type: T }>;
}

const ENSURE = parse({
  type: "ensurePostgres",
  instanceId: ID,
  version: "17",
  memoryMb: 512,
  backup: BACKUP,
});

interface Scene {
  container?: { status: string; spec: string } | null;
  restore?: { status: string } | null;
  dataVersion?: string;
  inRecovery?: string[];
  backups?: unknown;
  fail?: (call: HostCall) => Partial<ProcessResult> | undefined;
}

function sceneOf(scene: Scene = {}) {
  const recovery = [...(scene.inRecovery ?? ["f"])];
  const files: Record<string, string> = {};
  if (scene.dataVersion) {
    files["/var/lib/orbit/postgres/data/PG_VERSION"] = `${scene.dataVersion}\n`;
  }
  const host = createHostTestContext({
    files,
    respond: (call) => {
      const failed = scene.fail?.(call);
      if (failed) return failed;
      const { line, input = "" } = call;
      const last = call.args.at(-1);
      if (line.startsWith("docker image inspect")) return { code: 1 };
      if (line.startsWith("docker network inspect")) {
        return {
          stdout: '[{"Subnet":"172.18.0.0/16","Gateway":"172.18.0.1"}]\n',
        };
      }
      if (line.startsWith("docker inspect --type container")) {
        const state =
          last === "orbit-postgres" ? scene.container : scene.restore;
        if (!state) return { code: 1, stderr: "No such container" };
        const spec = "spec" in state ? state.spec : "";
        return {
          stdout: `${JSON.stringify({ Status: state.status })}|${JSON.stringify({ "orbit.postgres-spec": spec })}\n`,
        };
      }
      if (line.includes(" pgbackrest ") && line.endsWith(" info")) {
        return { stdout: JSON.stringify(scene.backups ?? []) };
      }
      if (line.includes("orbit-postgres-restore psql")) {
        if (input.includes("pg_is_in_recovery")) {
          return {
            stdout: `${recovery.length > 1 ? recovery.shift() : recovery[0]}\n`,
          };
        }
        if (input.includes("pg_database_size(datname)")) {
          return { stdout: "shop\t9000000\nguestbook\t4000000\n" };
        }
      }
      if (line.includes("psql")) {
        if (input.includes("SHOW server_version")) return { stdout: "17.2\n" };
        if (input.includes("pg_get_userbyid")) return { stdout: "shop\n" };
        if (input.includes("count(*)")) return { stdout: "0\n" };
        if (input.includes("pg_database_size(")) return { stdout: "123456\n" };
      }
      return undefined;
    },
  });
  return host;
}

function argvHasNoSecret(host: ReturnType<typeof sceneOf>) {
  for (const call of host.calls) {
    for (const secret of SECRETS) {
      expect(call.line, call.line).not.toContain(secret);
      for (const value of Object.values(call.env ?? {})) {
        expect(value).not.toContain(secret);
      }
    }
  }
  for (const log of host.logs) {
    for (const secret of SECRETS) expect(log).not.toContain(secret);
  }
}

function dockerRun(host: ReturnType<typeof sceneOf>, name: string) {
  return host.calls.find(
    (call) =>
      call.command === "docker" &&
      call.args[0] === "run" &&
      call.args.includes(name),
  );
}

describe("ensurePostgres", () => {
  it("builds the image, initializes the data, starts the container without a published port, and backs up", async () => {
    const host = sceneOf({ container: null });
    const output = await ensurePostgres(host.ctx, ENSURE);
    expect(output).toEqual({ kind: "postgres", version: "17.2" });

    const lines = host.lines();
    const index = (prefix: string) =>
      lines.findIndex((line) => line.startsWith(prefix));
    expect(
      index("docker build --pull --tag orbit/postgres:17"),
    ).toBeGreaterThan(-1);
    const build = host.calls.find((call) => call.args[0] === "build");
    expect(build?.input).toMatch(/^FROM postgres:17-bookworm/);
    expect(build?.args.at(-1)).toBe("-");
    expect(lines.some((line) => line.includes(" initdb "))).toBe(true);
    expect(lines).toContain(
      "install -d -m 0700 -o 999 -g 999 /var/lib/orbit/postgres/data",
    );

    const run = dockerRun(host, "orbit-postgres");
    if (!run) throw new Error("No docker run.");
    expect(run.args).toEqual(
      expect.arrayContaining([
        "--network",
        "orbit",
        "--memory",
        "512m",
        "--memory-swap",
        "512m",
      ]),
    );
    expect(run.args).not.toContain("--publish");
    expect(run.args).not.toContain("-p");
    expect(run.args.join(" ")).not.toMatch(/--publish|\s-p\s|:5432:/);
    expect(run.args.slice(-3)).toEqual([
      "postgres",
      "-c",
      "config_file=/etc/orbit-postgres/postgresql.conf",
    ]);

    // Ready, locked down, stanza made, first full backup, in that order.
    const ready = index("docker exec orbit-postgres pg_isready");
    const stanza = lines.findIndex((line) => line.endsWith("stanza-create"));
    const backup = lines.findIndex((line) =>
      line.endsWith("--type=full backup"),
    );
    expect(ready).toBeGreaterThan(
      index("docker run --detach --name orbit-postgres"),
    );
    expect(stanza).toBeGreaterThan(ready);
    expect(backup).toBeGreaterThan(stanza);
    expect(
      host.calls.some((call) =>
        call.input?.includes("REVOKE ALL ON DATABASE postgres FROM PUBLIC"),
      ),
    ).toBe(true);

    const hba = host.files.get("/var/lib/orbit/postgres/conf/pg_hba.conf");
    expect(hba).toContain("172.18.0.0/16  scram-sha-256");
    const conf = host.files.get("/var/lib/orbit/postgres/conf/postgresql.conf");
    expect(conf).toContain("password_encryption = 'scram-sha-256'");
    expect(conf).toContain("archive_mode = on");
    const repo = host.files.get(
      "/var/lib/orbit/postgres/pgbackrest/pgbackrest.conf",
    );
    expect(repo).toContain(`repo1-path=/${ID}/postgres`);
    expect(
      host.modes.get("/var/lib/orbit/postgres/pgbackrest/pgbackrest.conf"),
    ).toBe(0o600);
    expect(lines).toContain(
      "chown 999:999 /var/lib/orbit/postgres/pgbackrest/pgbackrest.conf",
    );
    argvHasNoSecret(host);
  });

  it("only reloads a running container with the same settings", async () => {
    const first = sceneOf({ container: null });
    await ensurePostgres(first.ctx, ENSURE);
    const spec = dockerRun(first, "orbit-postgres")
      ?.args.find((arg) => arg.startsWith("orbit.postgres-spec="))
      ?.split("=")[1];
    if (!spec) throw new Error("No spec label.");

    const again = sceneOf({
      container: { status: "running", spec },
      dataVersion: "17",
      backups: [
        {
          name: "main",
          status: { code: 0, message: "ok" },
          backup: [
            {
              label: "20261030-020000F",
              type: "full",
              timestamp: { start: 1, stop: 2 },
            },
          ],
        },
      ],
    });
    await ensurePostgres(again.ctx, ENSURE);
    expect(dockerRun(again, "orbit-postgres")).toBeUndefined();
    expect(again.lines().some((line) => line.includes(" initdb "))).toBe(false);
    expect(again.lines().some((line) => line.endsWith("backup"))).toBe(false);
    expect(
      again.calls.some((call) => call.input?.includes("pg_reload_conf()")),
    ).toBe(true);
  });

  it("recreates the container when the memory limit changes", async () => {
    const host = sceneOf({
      container: { status: "running", spec: "old" },
      dataVersion: "17",
    });
    await ensurePostgres(host.ctx, { ...ENSURE, memoryMb: 1024 });
    expect(host.lines()).toContain("docker stop --time 60 orbit-postgres");
    expect(dockerRun(host, "orbit-postgres")?.args).toContain("1024m");
  });

  it("refuses to start a different major version on existing data", async () => {
    const host = sceneOf({ dataVersion: "16" });
    await expect(ensurePostgres(host.ctx, ENSURE)).rejects.toThrow(
      /holds Postgres 16/,
    );
    expect(dockerRun(host, "orbit-postgres")).toBeUndefined();
  });

  it("does not archive and skips pgBackRest without backup storage", async () => {
    const host = sceneOf({ container: null });
    await ensurePostgres(host.ctx, { ...ENSURE, backup: null });
    expect(
      host.files.get("/var/lib/orbit/postgres/conf/postgresql.conf"),
    ).toContain("archive_mode = off");
    expect(host.calls.some((call) => call.args.includes("pgbackrest"))).toBe(
      false,
    );
    expect(host.removed).toContain(
      "/var/lib/orbit/postgres/pgbackrest/pgbackrest.conf",
    );
  });
});

describe("app databases", () => {
  const create = parse({
    type: "createAppDatabase",
    databaseId: ID,
    database: "shop",
    role: "shop",
    password: PASSWORD,
  });

  it("creates a least-privilege role and its own database, with SQL on stdin only", async () => {
    const host = sceneOf();
    await createAppDatabase(host.ctx, create);
    const sql = host.calls.map((call) => call.input ?? "").join("\n");
    expect(sql).toMatch(
      /CREATE ROLE "shop" WITH LOGIN NOSUPERUSER NOREPLICATION NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'SCRAM-SHA-256\$/,
    );
    expect(sql).toContain('CREATE DATABASE "shop" OWNER "shop"');
    expect(sql).toContain('REVOKE ALL ON DATABASE "shop" FROM PUBLIC');
    expect(sql).not.toContain(PASSWORD);
    for (const call of host.calls) {
      expect(call.args.slice(0, 5)).toEqual([
        "exec",
        "--interactive",
        "--user",
        "postgres",
        "orbit-postgres",
      ]);
    }
    argvHasNoSecret(host);
  });

  it("keeps the password and its verifier out of an error", async () => {
    const host = sceneOf({
      fail: (call) =>
        call.input?.includes("CREATE ROLE")
          ? {
              code: 1,
              stderr: `ERROR: boom ${PASSWORD}\nLINE 1: CREATE ROLE "shop" PASSWORD 'SCRAM-SHA-256$4096:abc'\n`,
            }
          : undefined,
    });
    const error = await createAppDatabase(host.ctx, create).catch(
      (caught: unknown) => caught as Error,
    );
    expect(error).toBeInstanceOf(Error);
    const text = error instanceof Error ? error.message : "";
    expect(text).toMatch(/exited with 1/);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("SCRAM-SHA-256$");
  });

  it("refuses a database that belongs to another role", async () => {
    const host = sceneOf({
      fail: (call) =>
        call.input?.includes("pg_database WHERE datname")
          ? { stdout: "1\n" }
          : call.input?.includes("pg_get_userbyid")
            ? { stdout: "other\n" }
            : undefined,
    });
    await expect(createAppDatabase(host.ctx, create)).rejects.toThrow(
      /belongs to another role/,
    );
  });

  it("drops the database with its connections, then the role", async () => {
    const host = sceneOf();
    await dropAppDatabase(
      host.ctx,
      parse({
        type: "dropAppDatabase",
        databaseId: ID,
        database: "shop",
        role: "shop",
      }),
    );
    expect(host.calls.map((call) => call.input?.trim())).toEqual([
      'DROP DATABASE IF EXISTS "shop" WITH (FORCE);',
      'DROP ROLE IF EXISTS "shop";',
    ]);
  });

  it("rotates the password with a new verifier", async () => {
    const host = sceneOf({
      fail: (call) =>
        call.input?.includes("pg_roles") ? { stdout: "1\n" } : undefined,
    });
    await rotateAppDatabasePassword(
      host.ctx,
      parse({
        type: "rotateAppDatabasePassword",
        databaseId: ID,
        role: "shop",
        password: PASSWORD,
      }),
    );
    const sql = host.calls.map((call) => call.input ?? "").join("\n");
    expect(sql).toMatch(/ALTER ROLE "shop" WITH PASSWORD 'SCRAM-SHA-256\$/);
    argvHasNoSecret(host);
  });
});

describe("restored copies", () => {
  const files = {
    "/var/lib/orbit/postgres/pgbackrest/pgbackrest.conf": "[global]\n",
  };

  function restoreScene(scene: Scene = {}) {
    const host = sceneOf({ restore: { status: "running" }, ...scene });
    for (const [path, content] of Object.entries(files)) {
      host.files.set(path, content);
    }
    return host;
  }

  it("restores into the side container off the orbit network, then lists its databases", async () => {
    const host = restoreScene({ inRecovery: ["t", "t", "f"] });
    const output = await restorePostgresCopy(
      host.ctx,
      parse({
        type: "restorePostgresCopy",
        restoreId: ID,
        version: "17",
        memoryMb: 256,
        target: { type: "time", time: "2026-10-30T10:00:00Z" },
      }),
    );
    expect(output).toEqual({
      kind: "postgresRestore",
      restoredBackup: null,
      databases: [
        { name: "shop", sizeBytes: 9_000_000 },
        { name: "guestbook", sizeBytes: 4_000_000 },
      ],
    });
    const lines = host.lines();
    expect(lines[0]).toBe("docker rm --force orbit-postgres-restore");
    const prep = dockerRun(host, "orbit-postgres-restore-prep");
    expect(prep?.args).toEqual(
      expect.arrayContaining([
        "--rm",
        "--network",
        "bridge",
        "pgbackrest",
        "--type=time",
        "--target=2026-10-30 10:00:00.000+00",
        "--target-action=promote",
        "restore",
      ]),
    );
    const side = dockerRun(host, "orbit-postgres-restore");
    expect(side?.args).toEqual(
      expect.arrayContaining(["--network", "bridge", "--memory", "256m"]),
    );
    expect(side?.args).not.toContain("orbit");
    expect(side?.args.join(" ")).not.toMatch(/--publish|\s-p\s/);
    const conf = host.files.get(
      "/var/lib/orbit/postgres/restore/conf/postgresql.conf",
    );
    expect(conf).toContain("archive_mode = off");
    expect(
      lines.findIndex((line) =>
        line.startsWith("docker run --rm --name orbit-postgres-restore-prep"),
      ),
    ).toBeLessThan(
      lines.findIndex((line) =>
        line.startsWith("docker run --detach --name orbit-postgres-restore"),
      ),
    );
  });

  it("refuses to restore without backup storage", async () => {
    const host = sceneOf();
    await expect(
      restorePostgresCopy(
        host.ctx,
        parse({
          type: "restorePostgresCopy",
          restoreId: ID,
          version: "17",
          memoryMb: 256,
          target: { type: "latest" },
        }),
      ),
    ).rejects.toThrow(/no backup storage/);
  });

  const copy = parse({
    type: "copyDatabaseFromRestore",
    databaseId: ID,
    restoreId: ID,
    source: "shop",
    database: "shop_restored_20261030",
    owner: "shop",
  });

  it("copies one database out through a dump file it always deletes", async () => {
    const host = restoreScene();
    const output = await copyDatabaseFromRestore(host.ctx, copy);
    expect(output).toEqual({ kind: "postgresCopy", sizeBytes: 123_456 });
    const lines = host.lines();
    const dump = lines.findIndex((line) =>
      line.startsWith(
        "docker exec --user postgres orbit-postgres-restore pg_dump",
      ),
    );
    const restore = lines.findIndex((line) =>
      line.startsWith("docker exec --user postgres orbit-postgres pg_restore"),
    );
    expect(dump).toBeGreaterThan(-1);
    expect(restore).toBeGreaterThan(dump);
    expect(lines[restore]).toContain("--role=shop");
    expect(lines[restore]).toContain("--dbname=shop_restored_20261030");
    expect(
      host.calls.some((call) =>
        call.input?.includes(
          'CREATE DATABASE "shop_restored_20261030" OWNER "shop"',
        ),
      ),
    ).toBe(true);
    expect(host.removed).toContain(
      "/var/lib/orbit/postgres/transfer/shop_restored_20261030.dump",
    );
  });

  it("drops the half-made database when pg_restore fails", async () => {
    const host = restoreScene({
      fail: (call) =>
        call.args.includes("pg_restore")
          ? { code: 1, stderr: "boom" }
          : undefined,
    });
    await expect(copyDatabaseFromRestore(host.ctx, copy)).rejects.toThrow();
    expect(
      host.calls.some((call) =>
        call.input?.includes(
          'DROP DATABASE IF EXISTS "shop_restored_20261030"',
        ),
      ),
    ).toBe(true);
    expect(host.removed).toContain(
      "/var/lib/orbit/postgres/transfer/shop_restored_20261030.dump",
    );
  });

  it("refuses to copy without a running restored copy", async () => {
    const host = sceneOf({ restore: null });
    await expect(copyDatabaseFromRestore(host.ctx, copy)).rejects.toThrow(
      /not running/,
    );
  });

  it("drops the side container and its files", async () => {
    const host = restoreScene();
    await dropPostgresRestore(host.ctx);
    expect(host.lines()).toContain("docker rm --force orbit-postgres-restore");
    expect(host.removed).toContain("/var/lib/orbit/postgres/restore");
  });
});

describe("Postgres metrics", () => {
  const ROW = JSON.stringify({
    version: "17.2",
    maxConnections: 100,
    connections: 3,
    databases: [{ name: "shop", sizeBytes: 8_000_000, connections: 2 }],
    lastArchivedAt: "2026-10-30T11:58:00.000Z",
    lastFailedArchiveAt: null,
  });
  const INFO = [
    {
      name: "main",
      status: { code: 0, message: "ok" },
      backup: [
        {
          label: "20261030-020000F",
          type: "full",
          timestamp: { start: 1_761_789_600, stop: 1_761_789_660 },
        },
      ],
    },
  ];

  function metricsScene(container: Scene["container"]) {
    const host = sceneOf({
      container,
      backups: INFO,
      fail: (call) =>
        call.input?.includes("json_build_object")
          ? { stdout: `${ROW}\n` }
          : call.line.startsWith("docker stats")
            ? {
                stdout:
                  '{"Name":"orbit-postgres","CPUPerc":"1.5%","MemUsage":"96MiB / 512MiB"}\n',
              }
            : undefined,
    });
    host.files.set("/var/lib/orbit/postgres/pgbackrest/pgbackrest.conf", "x");
    return host;
  }

  it("reports nothing when the server has no shared Postgres", async () => {
    const host = sceneOf({ container: null });
    expect(
      await createPostgresMetricsCollector(host.ctx).collect(),
    ).toBeUndefined();
  });

  it("reports sizes, connections and the last backup, and reads the backup list only every few minutes", async () => {
    const host = metricsScene({ status: "running", spec: "x" });
    const collector = createPostgresMetricsCollector(host.ctx);
    const first = await collector.collect();
    expect(first).toMatchObject({
      up: true,
      version: "17.2",
      connections: 3,
      memoryBytes: 96 * 2 ** 20,
      memoryLimitBytes: 512 * 2 ** 20,
      databases: [{ name: "shop", connections: 2 }],
      lastArchivedAt: "2026-10-30T11:58:00.000Z",
      lastBackup: { label: "20261030-020000F", type: "full" },
      restoreRunning: false,
    });
    expect(first?.backupInfo).toEqual(INFO);
    const second = await collector.collect();
    expect(second).not.toHaveProperty("backupInfo");
    expect(second?.lastBackup?.label).toBe("20261030-020000F");
    collector.invalidate();
    expect(await collector.collect()).toHaveProperty("backupInfo");
  });

  it("reports a stopped container as down", async () => {
    const host = metricsScene({ status: "exited", spec: "x" });
    expect(
      await createPostgresMetricsCollector(host.ctx).collect(),
    ).toMatchObject({
      up: false,
      databases: [],
    });
  });
});

describe("lanes and error reports", () => {
  it("keeps setup with deploys and backups in their own lane", () => {
    expect(hostLaneOf({ type: "ensurePostgres" })).toBe("build");
    expect(hostLaneOf({ type: "createAppDatabase" })).toBe("build");
    expect(hostLaneOf({ type: "rotateAppDatabasePassword" })).toBe("build");
    expect(hostLaneOf({ type: "deployApp" })).toBe("build");
    expect(hostLaneOf({ type: "backupPostgres" })).toBe("postgres");
    expect(hostLaneOf({ type: "restorePostgresCopy" })).toBe("postgres");
    expect(hostLaneOf({ type: "restartApp" })).toBe("control");
  });

  it("strips backup keys from a failed command's error before Orbit sees it", async () => {
    const reports: { error: string | null }[] = [];
    const queue = createCommandQueue(
      {
        ctx: {
          files: {
            read: () => Promise.resolve(null),
            write: () => Promise.resolve(),
            remove: () => Promise.resolve(),
          },
          sleep: () => Promise.resolve(),
          log: () => undefined,
          config: { bootstrapToken: null, mode: "host" },
        },
        client: {
          result: (_token: string, body: { error: string | null }) => {
            reports.push(body);
            return Promise.resolve();
          },
        } as never,
        execute: () =>
          Promise.reject(
            new Error(
              `S3 refused ${BACKUP.secretKey} with ${BACKUP.cipherPass}`,
            ),
          ),
        laneOf: hostLaneOf,
      },
      () => "token",
    );
    await queue.enqueue([{ id: ID, command: ENSURE }]);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.error).toContain("[redacted]");
    expect(reports[0]?.error).not.toContain(BACKUP.secretKey);
    expect(reports[0]?.error).not.toContain(BACKUP.cipherPass);
  });
});
