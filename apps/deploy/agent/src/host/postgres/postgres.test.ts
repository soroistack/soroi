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
  grantDatabaseAccess,
  revokeDatabaseAccess,
  rotateAppDatabasePassword,
} from "./app-database-commands";
import { ensurePostgres, removePostgres } from "./postgres-instance";
import { createPostgresMetricsCollector } from "./postgres-metrics";
import { sshAskpassAnswer } from "./repo-login";
import {
  copyDatabaseFromRestore,
  dropPostgresRestore,
  restorePostgresCopy,
} from "./restore-copy";

const ID = "11111111-1111-4111-8111-111111111111";
const PASSWORD = "S3cretAppPassw0rd-abcdefghijklmnop";
const HOST_KEY =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDokkrTestHostKey0123456789abcdefghijk";
const BACKUP = {
  type: "sftp" as const,
  host: "u123456-sub3.your-storagebox.de",
  port: 23,
  user: "u123456-sub3",
  password: "SubAccount-Passw0rd-abcdefgh",
  hostKeys: [HOST_KEY],
  credentialVersion: 1,
  path: "/postgres",
  cipherPass: "CipherPassValue0123456789abcdefghij",
  retentionDays: 14,
};
const SECRETS = [PASSWORD, BACKUP.password, BACKUP.cipherPass];
const REPO_DIR = "/var/lib/dokkr/postgres/pgbackrest";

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
  // Networks the Postgres container is on.
  networks?: string[];
  fail?: (call: HostCall) => Partial<ProcessResult> | undefined;
}

function sceneOf(scene: Scene = {}) {
  const recovery = [...(scene.inRecovery ?? ["f"])];
  const files: Record<string, string> = {};
  if (scene.dataVersion) {
    files["/var/lib/dokkr/postgres/data/PG_VERSION"] = `${scene.dataVersion}\n`;
  }
  const host = createHostTestContext({
    files,
    respond: (call) => {
      const failed = scene.fail?.(call);
      if (failed) return failed;
      const { line, input = "" } = call;
      const last = call.args.at(-1);
      if (line.startsWith("docker image inspect")) return { code: 1 };
      if (
        line.startsWith("docker inspect --type container") &&
        line.includes("NetworkSettings")
      ) {
        if (!scene.container) return { code: 1, stderr: "No such container" };
        const networks = Object.fromEntries(
          (scene.networks ?? ["dokkr"]).map((name) => [name, {}]),
        );
        return {
          stdout: `${scene.container.status === "running"}|${JSON.stringify(networks)}\n`,
        };
      }
      if (line.startsWith("docker inspect --type container")) {
        const state =
          last === "dokkr-postgres" ? scene.container : scene.restore;
        if (!state) return { code: 1, stderr: "No such container" };
        const spec = "spec" in state ? state.spec : "";
        return {
          stdout: `${JSON.stringify({ Status: state.status })}|${JSON.stringify({ "dokkr.postgres-spec": spec })}\n`,
        };
      }
      if (line.includes(" pgbackrest ") && line.endsWith(" info")) {
        return { stdout: JSON.stringify(scene.backups ?? []) };
      }
      if (line.includes("dokkr-postgres-restore psql")) {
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
      index("docker build --pull --tag dokkr/postgres:17"),
    ).toBeGreaterThan(-1);
    const build = host.calls.find((call) => call.args[0] === "build");
    expect(build?.input).toMatch(/^FROM postgres:17-bookworm/);
    expect(build?.args.at(-1)).toBe("-");
    expect(lines.some((line) => line.includes(" initdb "))).toBe(true);
    expect(lines).toContain(
      "install -d -m 0700 -o 999 -g 999 /var/lib/dokkr/postgres/data",
    );

    const run = dockerRun(host, "dokkr-postgres");
    if (!run) throw new Error("No docker run.");
    expect(run.args).toEqual(
      expect.arrayContaining([
        "--network",
        "dokkr",
        "--memory",
        "512m",
        "--memory-swap",
        "512m",
      ]),
    );
    // Loopback only: the internet never reaches Postgres, SSH connections to the server do.
    const published = run.args.flatMap((arg, index) =>
      run.args[index - 1] === "--publish" || run.args[index - 1] === "-p"
        ? [arg]
        : [],
    );
    expect(published).toEqual(["127.0.0.1:15432:5432"]);
    expect(run.args.slice(-3)).toEqual([
      "postgres",
      "-c",
      "config_file=/etc/dokkr-postgres/postgresql.conf",
    ]);

    // Ready, locked down, stanza made, first full backup, in that order.
    const ready = index("docker exec dokkr-postgres pg_isready");
    const stanza = lines.findIndex((line) => line.endsWith("stanza-create"));
    const backup = lines.findIndex((line) =>
      line.endsWith("--type=full backup"),
    );
    expect(ready).toBeGreaterThan(
      index("docker run --detach --name dokkr-postgres"),
    );
    expect(stanza).toBeGreaterThan(ready);
    expect(backup).toBeGreaterThan(stanza);
    expect(
      host.calls.some((call) =>
        call.input?.includes("REVOKE ALL ON DATABASE postgres FROM PUBLIC"),
      ),
    ).toBe(true);

    const hba = host.files.get("/var/lib/dokkr/postgres/conf/pg_hba.conf");
    expect(hba).toMatch(/host\s+all\s+all\s+samenet\s+scram-sha-256/);
    const conf = host.files.get("/var/lib/dokkr/postgres/conf/postgresql.conf");
    expect(conf).toContain("password_encryption = 'scram-sha-256'");
    expect(conf).toContain("archive_mode = on");
    const repo = host.files.get(
      "/var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf",
    );
    expect(repo).toContain("repo1-type=sftp");
    expect(repo).toContain("repo1-path=/postgres");
    expect(repo).toContain("repo1-sftp-host=u123456-sub3.your-storagebox.de");
    expect(repo).toContain("repo1-sftp-host-port=23");
    expect(repo).toContain(
      "repo1-sftp-private-key-file=/etc/pgbackrest/repo-key",
    );
    expect(repo).toContain("repo1-sftp-known-host=/etc/pgbackrest/known_hosts");
    expect(repo).toContain("repo1-sftp-host-key-check-type=strict");
    expect(repo).not.toMatch(/s3|password/i);
    // The key login is in place before the stanza is made.
    expect(
      lines.findIndex((line) => line.startsWith("sftp -b -")),
    ).toBeLessThan(stanza);
    expect(
      host.modes.get("/var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf"),
    ).toBe(0o600);
    expect(lines).toContain(
      "chown 999:999 /var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf",
    );
    argvHasNoSecret(host);
  });

  it("only reloads a running container with the same settings", async () => {
    const first = sceneOf({ container: null });
    await ensurePostgres(first.ctx, ENSURE);
    const spec = dockerRun(first, "dokkr-postgres")
      ?.args.find((arg) => arg.startsWith("dokkr.postgres-spec="))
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
    expect(dockerRun(again, "dokkr-postgres")).toBeUndefined();
    expect(again.lines().some((line) => line.includes(" initdb "))).toBe(false);
    expect(again.lines().some((line) => line.endsWith("backup"))).toBe(false);
    expect(
      again.calls.some((call) => call.input?.includes("pg_reload_conf()")),
    ).toBe(true);
  });

  it("pulls a new base image on refresh and restarts only when the image changed", async () => {
    const first = sceneOf({ container: null });
    await ensurePostgres(first.ctx, ENSURE);
    const spec = dockerRun(first, "dokkr-postgres")
      ?.args.find((arg) => arg.startsWith("dokkr.postgres-spec="))
      ?.split("=")[1];
    if (!spec) throw new Error("No spec label.");
    const refreshScene = (ids: string[]) =>
      sceneOf({
        container: { status: "running", spec },
        dataVersion: "17",
        backups: [{ name: "main", backup: [{ label: "20261030-020000F" }] }],
        fail: (call) =>
          call.line ===
          "docker image inspect --format {{.Id}} dokkr/postgres:17"
            ? { stdout: `${ids.shift() ?? ""}\n` }
            : undefined,
      });

    const patched = refreshScene(["sha256:old", "sha256:new"]);
    await ensurePostgres(patched.ctx, { ...ENSURE, refreshImage: true });
    expect(
      patched.lines().some((line) => line.startsWith("docker build --pull")),
    ).toBe(true);
    expect(patched.lines()).toContain("docker stop --time 60 dokkr-postgres");
    expect(dockerRun(patched, "dokkr-postgres")).toBeDefined();

    const unchanged = refreshScene(["sha256:same", "sha256:same"]);
    await ensurePostgres(unchanged.ctx, { ...ENSURE, refreshImage: true });
    expect(
      unchanged.lines().some((line) => line.startsWith("docker build --pull")),
    ).toBe(true);
    expect(dockerRun(unchanged, "dokkr-postgres")).toBeUndefined();
  });

  it("recreates the container when the memory limit changes", async () => {
    const host = sceneOf({
      container: { status: "running", spec: "old" },
      dataVersion: "17",
    });
    await ensurePostgres(host.ctx, { ...ENSURE, memoryMb: 1024 });
    expect(host.lines()).toContain("docker stop --time 60 dokkr-postgres");
    expect(dockerRun(host, "dokkr-postgres")?.args).toContain("1024m");
  });

  it("puts a recreated container back on the app networks the old one was on", async () => {
    const host = sceneOf({
      container: { status: "running", spec: "old" },
      dataVersion: "17",
      networks: ["dokkr", "dokkr-app-shop", "dokkr-app-guestbook"],
    });
    await ensurePostgres(host.ctx, { ...ENSURE, memoryMb: 1024 });
    const lines = host.lines();
    const run = lines.findIndex((line) =>
      line.startsWith("docker run --detach --name dokkr-postgres"),
    );
    const joined = lines.filter((line) =>
      line.startsWith("docker network connect"),
    );
    expect(joined).toEqual([
      "docker network connect dokkr-app-shop dokkr-postgres",
      "docker network connect dokkr-app-guestbook dokkr-postgres",
    ]);
    expect(lines.indexOf(joined[0] ?? "")).toBeGreaterThan(run);
  });

  it("refuses to start a different major version on existing data", async () => {
    const host = sceneOf({ dataVersion: "16" });
    await expect(ensurePostgres(host.ctx, ENSURE)).rejects.toThrow(
      /holds Postgres 16/,
    );
    expect(dockerRun(host, "dokkr-postgres")).toBeUndefined();
  });

  describe("backup repository login", () => {
    function sftpCalls(host: ReturnType<typeof sceneOf>) {
      return host.calls.filter((call) => call.command === "sftp");
    }

    it("pins the host keys, makes a key pair and installs it once with the password", async () => {
      const host = sceneOf({ container: null });
      await ensurePostgres(host.ctx, ENSURE);

      expect(host.files.get(`${REPO_DIR}/known_hosts`)).toBe(
        `[u123456-sub3.your-storagebox.de]:23 ${HOST_KEY}\n`,
      );
      const keygen = host.calls.find((call) => call.command === "ssh-keygen");
      expect(keygen?.args).toEqual(
        expect.arrayContaining(["-t", "rsa", "-b", "4096", "-m", "PEM"]),
      );
      expect(keygen?.args.at(-1)).toBe(`${REPO_DIR}/repo-key`);
      expect(host.lines()).toContain(`chown 999:999 ${REPO_DIR}/repo-key`);

      const [install, check] = sftpCalls(host);
      for (const call of [install, check]) {
        expect(call?.args).toEqual(
          expect.arrayContaining([
            "-P",
            "23",
            "StrictHostKeyChecking=yes",
            `UserKnownHostsFile=${REPO_DIR}/known_hosts`,
            "GlobalKnownHostsFile=/dev/null",
          ]),
        );
        expect(call?.args.at(-1)).toBe(
          "u123456-sub3@u123456-sub3.your-storagebox.de",
        );
      }
      // The password comes from a root-only file through the agent as askpass.
      expect(install?.env).toEqual({
        SSH_ASKPASS: "/usr/local/bin/dokkr-agent",
        SSH_ASKPASS_REQUIRE: "force",
        DOKKR_SSH_ASKPASS_FILE: "/var/lib/dokkr/postgres/repo-password",
      });
      expect(install?.input).toContain(
        `put ${REPO_DIR}/repo-key.pub .ssh/authorized_keys`,
      );
      const passwordFile = host.written.find(
        (file) => file.path === "/var/lib/dokkr/postgres/repo-password",
      );
      expect(passwordFile?.mode).toBe(0o600);
      expect(host.removed).toContain("/var/lib/dokkr/postgres/repo-password");
      expect(host.files.has("/var/lib/dokkr/postgres/repo-password")).toBe(
        false,
      );
      // The check logs in with the key only.
      expect(check?.args).toEqual(
        expect.arrayContaining([
          "-b",
          "-i",
          `${REPO_DIR}/repo-key`,
          "PasswordAuthentication=no",
        ]),
      );
      expect(host.files.get(`${REPO_DIR}/repo-key.state`)).toBe(
        "1 u123456-sub3@u123456-sub3.your-storagebox.de:23\n",
      );
      // The password is on disk only in the file the agent deletes.
      for (const file of host.written) {
        if (file.path.endsWith("repo-password")) continue;
        expect(file.content).not.toContain(BACKUP.password);
      }
      argvHasNoSecret(host);
    });

    it("keeps an installed key and replaces it when the credentials rotate", async () => {
      const files = {
        [`${REPO_DIR}/repo-key.pub`]: "ssh-rsa AAAA old",
        [`${REPO_DIR}/repo-key.state`]:
          "1 u123456-sub3@u123456-sub3.your-storagebox.de:23\n",
      };
      const same = sceneOf({ container: null });
      for (const [path, content] of Object.entries(files)) {
        await same.ctx.files.write(path, content, 0o600);
      }
      await ensurePostgres(same.ctx, ENSURE);
      expect(sftpCalls(same)).toEqual([]);
      expect(same.calls.some((call) => call.command === "ssh-keygen")).toBe(
        false,
      );

      const rotated = sceneOf({ container: null });
      for (const [path, content] of Object.entries(files)) {
        await rotated.ctx.files.write(path, content, 0o600);
      }
      await ensurePostgres(rotated.ctx, {
        ...ENSURE,
        backup: {
          ...BACKUP,
          credentialVersion: 2,
          password: "N3w-Passw0rd-abcdefgh",
        },
      });
      expect(rotated.removed).toContain(`${REPO_DIR}/repo-key`);
      expect(sftpCalls(rotated)).toHaveLength(2);
      expect(rotated.files.get(`${REPO_DIR}/repo-key.state`)).toMatch(/^2 /);
    });

    it("fails without marking the key installed when the key login does not work", async () => {
      const host = sceneOf({
        container: null,
        fail: (call) =>
          call.command === "sftp" && call.args[0] === "-b"
            ? { code: 255, stderr: "Permission denied (publickey)." }
            : undefined,
      });
      await expect(ensurePostgres(host.ctx, ENSURE)).rejects.toThrow(
        /did not accept the new key/,
      );
      expect(host.files.has(`${REPO_DIR}/repo-key.state`)).toBe(false);
      expect(host.files.has("/var/lib/dokkr/postgres/repo-password")).toBe(
        false,
      );
      expect(host.lines().some((line) => line.endsWith("stanza-create"))).toBe(
        false,
      );
    });

    it("keeps the password out of a failed install's error", async () => {
      const host = sceneOf({
        container: null,
        fail: (call) =>
          call.command === "sftp" && call.args[0] !== "-b"
            ? { code: 1, stderr: `denied ${BACKUP.password}` }
            : undefined,
      });
      const error = await ensurePostgres(host.ctx, ENSURE).then(
        () => null,
        (caught: unknown) => caught,
      );
      if (!(error instanceof Error)) throw new Error("It did not fail.");
      expect(error.message).toMatch(/sftp/);
      expect(error.message).not.toContain(BACKUP.password);
      expect(host.files.has("/var/lib/dokkr/postgres/repo-password")).toBe(
        false,
      );
    });

    it("moves an instance from Object Storage: new SFTP repository, new stanza, fresh full backup", async () => {
      const host = sceneOf({
        container: { status: "running", spec: "old" },
        dataVersion: "17",
        // The new repository is empty.
        backups: [],
      });
      await host.ctx.files.write(
        `${REPO_DIR}/pgbackrest.conf`,
        "[global]\nrepo1-type=s3\nrepo1-s3-key=OLDKEY\n",
        0o600,
      );
      await ensurePostgres(host.ctx, ENSURE);
      const repo = host.files.get(`${REPO_DIR}/pgbackrest.conf`) ?? "";
      expect(repo).toContain("repo1-type=sftp");
      expect(repo).not.toContain("s3");
      const lines = host.lines();
      const stanza = lines.findIndex((line) => line.endsWith("stanza-create"));
      expect(stanza).toBeGreaterThan(-1);
      expect(
        lines.findIndex((line) => line.endsWith("--type=full backup")),
      ).toBeGreaterThan(stanza);
    });
  });

  it("answers ssh's password prompt only from the agent's own password file", async () => {
    const read = (path: string) => Promise.resolve(`pw-from ${path}\n`);
    const env = {
      DOKKR_SSH_ASKPASS_FILE: "/var/lib/dokkr/postgres/repo-password",
    };
    expect(await sshAskpassAnswer("u1@host's password: ", env, read)).toBe(
      "pw-from /var/lib/dokkr/postgres/repo-password",
    );
    expect(await sshAskpassAnswer("Are you sure (yes/no)?", env, read)).toBe(
      "",
    );
    expect(
      await sshAskpassAnswer(
        "Password: ",
        { DOKKR_SSH_ASKPASS_FILE: "/etc/shadow" },
        read,
      ),
    ).toBeNull();
    expect(await sshAskpassAnswer("Password: ", {}, read)).toBeNull();
  });

  it("does not archive and skips pgBackRest without backup storage", async () => {
    const host = sceneOf({ container: null });
    await ensurePostgres(host.ctx, { ...ENSURE, backup: null });
    expect(
      host.files.get("/var/lib/dokkr/postgres/conf/postgresql.conf"),
    ).toContain("archive_mode = off");
    expect(host.calls.some((call) => call.args.includes("pgbackrest"))).toBe(
      false,
    );
    expect(host.removed).toContain(
      "/var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf",
    );
    expect(host.removed).toContain(`${REPO_DIR}/repo-key`);
    expect(host.calls.some((call) => call.command === "sftp")).toBe(false);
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
        "dokkr-postgres",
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

describe("access to another app's database", () => {
  const grant = (allowCreate = false) =>
    parse({
      type: "grantDatabaseAccess",
      accessId: ID,
      database: "account",
      role: "soroi_posts",
      password: PASSWORD,
      allowCreate,
    });
  const revoke = parse({
    type: "revokeDatabaseAccess",
    accessId: ID,
    database: "account",
    role: "soroi_posts",
  });
  // The database exists. roleState answers the role check: null means no such role.
  const scene = (roleState: string | null) =>
    sceneOf({
      fail: (call) => {
        if (call.input?.includes("count(*) FROM pg_database")) {
          return { stdout: "1\n" };
        }
        if (call.input?.includes("FROM pg_roles r")) {
          return { stdout: roleState ? `${roleState}\n` : "" };
        }
        if (call.input?.includes("pg_get_userbyid")) {
          return { stdout: "account\n" };
        }
        return undefined;
      },
    });
  const sqlOf = (host: ReturnType<typeof sceneOf>) =>
    host.calls.map((call) => call.input ?? "").join("\n");

  it("creates a least-privilege role with CONNECT only, and no secret in argv", async () => {
    const host = scene(null);
    await grantDatabaseAccess(host.ctx, grant());
    const sql = sqlOf(host);
    expect(sql).toMatch(
      /CREATE ROLE "soroi_posts" WITH LOGIN NOSUPERUSER NOREPLICATION NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'SCRAM-SHA-256\$/,
    );
    expect(sql).toContain(
      'GRANT CONNECT ON DATABASE "account" TO "soroi_posts"',
    );
    expect(sql).not.toContain("CREATE DATABASE");
    expect(sql).not.toContain(PASSWORD);
    argvHasNoSecret(host);
  });

  it("grants CREATE too when the app makes its own schema", async () => {
    const host = scene(null);
    await grantDatabaseAccess(host.ctx, grant(true));
    expect(sqlOf(host)).toContain(
      'GRANT CONNECT, CREATE ON DATABASE "account" TO "soroi_posts"',
    );
  });

  it("adopts a role made by hand: new password and the app role's limits", async () => {
    const host = scene("ok");
    await grantDatabaseAccess(host.ctx, grant());
    const sql = sqlOf(host);
    expect(sql).not.toContain("CREATE ROLE");
    expect(sql).toMatch(
      /ALTER ROLE "soroi_posts" WITH PASSWORD 'SCRAM-SHA-256\$/,
    );
    expect(sql).toContain(
      'ALTER ROLE "soroi_posts" WITH LOGIN NOSUPERUSER NOREPLICATION NOBYPASSRLS NOCREATEDB NOCREATEROLE',
    );
    argvHasNoSecret(host);
  });

  it("refuses a superuser and an app's own role", async () => {
    await expect(
      grantDatabaseAccess(scene("superuser").ctx, grant()),
    ).rejects.toThrow(/superuser/);
    const owner = scene("owner");
    await expect(grantDatabaseAccess(owner.ctx, grant())).rejects.toThrow(
      /owns a database/,
    );
    expect(sqlOf(owner)).not.toContain("ALTER ROLE");
  });

  it("refuses a database that does not exist", async () => {
    const host = sceneOf();
    await expect(grantDatabaseAccess(host.ctx, grant())).rejects.toThrow(
      /does not exist/,
    );
    expect(sqlOf(host)).not.toContain("CREATE ROLE");
  });

  it("gives what the role owns to the database owner, then drops the role", async () => {
    const host = scene("ok");
    await revokeDatabaseAccess(host.ctx, revoke);
    const release = host.calls.find((call) =>
      call.input?.includes("REASSIGN OWNED"),
    );
    expect(release?.input?.trim()).toBe(
      'BEGIN; REASSIGN OWNED BY "soroi_posts" TO "account"; DROP OWNED BY "soroi_posts"; COMMIT;',
    );
    expect(release?.args).toContain("account");
    const sql = sqlOf(host);
    expect(sql).toContain("pg_terminate_backend");
    expect(sql).toContain(
      'REVOKE ALL ON DATABASE "account" FROM "soroi_posts"',
    );
    expect(host.calls.at(-1)?.input?.trim()).toBe(
      'DROP ROLE IF EXISTS "soroi_posts";',
    );
  });

  it("counts a role that is gone as revoked", async () => {
    const host = scene(null);
    await revokeDatabaseAccess(host.ctx, revoke);
    expect(host.calls).toHaveLength(1);
  });

  it("never drops a superuser or an app's own role", async () => {
    const host = scene("owner");
    await expect(revokeDatabaseAccess(host.ctx, revoke)).rejects.toThrow(
      /owns a database/,
    );
    expect(sqlOf(host)).not.toContain("DROP");
  });
});

describe("restored copies", () => {
  const files = {
    "/var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf": "[global]\n",
  };

  function restoreScene(scene: Scene = {}) {
    const host = sceneOf({ restore: { status: "running" }, ...scene });
    for (const [path, content] of Object.entries(files)) {
      host.files.set(path, content);
    }
    return host;
  }

  it("restores into the side container off the dokkr network, then lists its databases", async () => {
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
    expect(lines[0]).toBe("docker rm --force dokkr-postgres-restore");
    const prep = dockerRun(host, "dokkr-postgres-restore-prep");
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
    const side = dockerRun(host, "dokkr-postgres-restore");
    expect(side?.args).toEqual(
      expect.arrayContaining(["--network", "bridge", "--memory", "256m"]),
    );
    expect(side?.args).not.toContain("dokkr");
    expect(side?.args.join(" ")).not.toMatch(/--publish|\s-p\s/);
    const conf = host.files.get(
      "/var/lib/dokkr/postgres/restore/conf/postgresql.conf",
    );
    expect(conf).toContain("archive_mode = off");
    expect(
      lines.findIndex((line) =>
        line.startsWith("docker run --rm --name dokkr-postgres-restore-prep"),
      ),
    ).toBeLessThan(
      lines.findIndex((line) =>
        line.startsWith("docker run --detach --name dokkr-postgres-restore"),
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
        "docker exec --user postgres dokkr-postgres-restore pg_dump",
      ),
    );
    const restore = lines.findIndex((line) =>
      line.startsWith("docker exec --user postgres dokkr-postgres pg_restore"),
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
      "/var/lib/dokkr/postgres/transfer/shop_restored_20261030.dump",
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
      "/var/lib/dokkr/postgres/transfer/shop_restored_20261030.dump",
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
    expect(host.lines()).toContain("docker rm --force dokkr-postgres-restore");
    expect(host.removed).toContain("/var/lib/dokkr/postgres/restore");
  });
});

describe("removePostgres", () => {
  it("refuses while the instance still holds a database and removes nothing", async () => {
    const host = sceneOf({
      container: { status: "running", spec: "x" },
      fail: (call) =>
        call.input?.includes("NOT datistemplate")
          ? { stdout: "shop\n" }
          : undefined,
    });
    await expect(removePostgres(host.ctx)).rejects.toThrow(
      /still holds database shop/,
    );
    expect(host.lines().some((line) => line.includes(" rm "))).toBe(false);
    expect(host.removed).toEqual([]);
  });

  it("stops the empty instance, removes its containers and deletes its data", async () => {
    const host = sceneOf({ container: { status: "running", spec: "x" } });
    await removePostgres(host.ctx);
    const lines = host.lines();
    expect(lines).toContain("docker rm --force dokkr-postgres-restore");
    expect(lines).toContain("docker stop --time 60 dokkr-postgres");
    expect(lines).toContain("docker rm --force dokkr-postgres");
    expect(host.removed).toEqual(["/var/lib/dokkr/postgres"]);
  });

  it("removes the data of an instance whose container is gone", async () => {
    const host = sceneOf({ container: null });
    await removePostgres(host.ctx);
    expect(host.lines()).not.toContain("docker stop --time 60 dokkr-postgres");
    expect(host.removed).toEqual(["/var/lib/dokkr/postgres"]);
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
                  '{"Name":"dokkr-postgres","CPUPerc":"1.5%","MemUsage":"96MiB / 512MiB"}\n',
              }
            : undefined,
    });
    host.files.set("/var/lib/dokkr/postgres/pgbackrest/pgbackrest.conf", "x");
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
    expect(hostLaneOf({ type: "grantDatabaseAccess" })).toBe("build");
    expect(hostLaneOf({ type: "revokeDatabaseAccess" })).toBe("build");
    expect(hostLaneOf({ type: "deployApp" })).toBe("build");
    expect(hostLaneOf({ type: "backupPostgres" })).toBe("postgres");
    expect(hostLaneOf({ type: "restorePostgresCopy" })).toBe("postgres");
    expect(hostLaneOf({ type: "restartApp" })).toBe("control");
  });

  it("strips backup keys from a failed command's error before Dokkr sees it", async () => {
    const reports: { error: string | null }[] = [];
    const queue = createCommandQueue(
      {
        ctx: {
          files: {
            read: () => Promise.resolve(null),
            write: () => Promise.resolve(),
            remove: () => Promise.resolve(),
            realPath: (path) => Promise.resolve(path),
            symlinks: () => Promise.resolve([]),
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
              `SFTP refused ${BACKUP.password} with ${BACKUP.cipherPass}`,
            ),
          ),
        laneOf: hostLaneOf,
      },
      () => "token",
    );
    await queue.enqueue([{ id: ID, command: ENSURE }]);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.error).toContain("[redacted]");
    expect(reports[0]?.error).not.toContain(BACKUP.password);
    expect(reports[0]?.error).not.toContain(BACKUP.cipherPass);
  });
});
