import { describe, expect, it } from "vitest";

import { runCommand } from "./commands";
import { createTestContext } from "./test-context";

const PASSWORD = "Zx9-very-secret-password-0123456789abcdef";

function psqlCalls(
  calls: { command: string; args: string[]; input: string | undefined }[],
) {
  return calls.filter(
    (call) => call.command === "runuser" && call.args.includes("psql"),
  );
}

describe("agent command handlers", () => {
  it("never puts SQL or secrets in argv and never uses a shell", async () => {
    const { ctx, calls } = createTestContext({
      respond: (call) =>
        call.input?.includes("pg_roles") ? { stdout: "0\n" } : undefined,
    });
    await runCommand(ctx, {
      type: "createUser",
      role: "app_admin",
      password: PASSWORD,
      database: "app",
      createDb: true,
      createRole: true,
    });
    for (const call of calls) {
      expect(call.command).not.toMatch(/^(sh|bash)$/);
      expect(call.args.join(" ")).not.toContain(PASSWORD);
      expect(call.args.join(" ")).not.toContain("SCRAM");
      expect(call.input ?? "").not.toContain(PASSWORD);
    }
    const sql = psqlCalls(calls).map((call) => call.input ?? "");
    expect(sql[0]).toContain("FROM pg_roles WHERE rolname = 'app_admin'");
    expect(sql[1]).toMatch(
      /^CREATE ROLE "app_admin" WITH LOGIN NOSUPERUSER .*CREATEDB CREATEROLE PASSWORD 'SCRAM-SHA-256\$4096:/,
    );
    expect(sql[2]).toContain(
      'GRANT ALL PRIVILEGES ON DATABASE "app" TO "app_admin"',
    );
    expect(psqlCalls(calls)[3]?.args).toEqual(
      expect.arrayContaining(["-d", "app"]),
    );
    expect(sql[3]).toContain('GRANT ALL ON SCHEMA public TO "app_admin"');
    expect(psqlCalls(calls)[0]?.args.slice(0, 4)).toEqual([
      "-u",
      "postgres",
      "--",
      "psql",
    ]);
  });

  it("rotates an existing role's password with ALTER ROLE", async () => {
    const { ctx, calls } = createTestContext({
      respond: (call) =>
        call.input?.includes("pg_roles") ? { stdout: "1\n" } : undefined,
    });
    await runCommand(ctx, {
      type: "rotatePassword",
      role: "app_admin",
      password: PASSWORD,
    });
    const sql = psqlCalls(calls).map((call) => call.input ?? "");
    expect(sql[1]).toMatch(
      /^ALTER ROLE "app_admin" WITH PASSWORD 'SCRAM-SHA-256\$/,
    );
  });

  it("refuses to rotate a role that does not exist", async () => {
    const { ctx } = createTestContext({
      respond: (call) =>
        call.input?.includes("pg_roles") ? { stdout: "0\n" } : undefined,
    });
    await expect(
      runCommand(ctx, {
        type: "rotatePassword",
        role: "ghost",
        password: PASSWORD,
      }),
    ).rejects.toThrow(/does not exist/);
  });

  it("hides the verifier when psql fails", async () => {
    const { ctx } = createTestContext({
      respond: (call) =>
        call.input?.includes("pg_roles")
          ? { stdout: "1\n" }
          : call.input?.startsWith("ALTER ROLE")
            ? {
                code: 3,
                stderr: `ERROR:  boom\nLINE 1: ALTER ROLE "x" WITH PASSWORD 'SCRAM-SHA-256$4096:abc'\n`,
              }
            : undefined,
    });
    const error = await runCommand(ctx, {
      type: "rotatePassword",
      role: "x",
      password: PASSWORD,
    }).catch((caught: unknown) => caught);
    expect(String(error)).toContain("boom");
    expect(String(error)).not.toContain("SCRAM");
  });

  it("creates a database only when it is missing", async () => {
    const { ctx, calls } = createTestContext({
      respond: (call) =>
        call.input?.includes("pg_database") ? { stdout: "1\n" } : undefined,
    });
    await runCommand(ctx, {
      type: "createDatabase",
      database: "app",
      owner: "app_admin",
    });
    const sql = psqlCalls(calls).map((call) => call.input ?? "");
    expect(
      sql.some((statement) => statement.startsWith("CREATE DATABASE")),
    ).toBe(false);
    expect(sql).toContain('REVOKE ALL ON DATABASE "app" FROM PUBLIC;\n');
  });

  it("applies access rules: listen addresses, pg_hba, ufw, then restart", async () => {
    const { ctx, files, lines } = createTestContext();
    const output = await runCommand(ctx, {
      type: "applyAccessConfig",
      privateNetworkCidr: "10.0.0.0/16",
      publicAccess: true,
      allowedCidrs: ["198.51.100.0/24"],
      restart: false,
    });
    expect(output).toEqual({
      kind: "access",
      listenAddresses: ["localhost", "203.0.113.10", "10.0.0.2"],
    });
    expect(
      files.get("/etc/postgresql/17/main/conf.d/95-listen.conf"),
    ).toContain("'localhost,203.0.113.10,10.0.0.2'");
    expect(files.get("/etc/postgresql/17/main/pg_hba.conf")).toContain(
      "198.51.100.0/24  scram-sha-256",
    );
    expect(lines()).toEqual(
      expect.arrayContaining([
        "ufw --force reset",
        "ufw default deny incoming",
        "ufw allow from 10.0.0.0/16 to any port 5432 proto tcp",
        "ufw allow from 198.51.100.0/24 to any port 5432 proto tcp",
        "ufw --force enable",
        // The listen addresses changed, so Postgres restarts even without restart: true.
        "systemctl restart postgresql@17-main",
      ]),
    );
  });

  it("only reloads when the listen addresses stay the same", async () => {
    const { ctx, lines } = createTestContext({
      files: {
        "/etc/postgresql/17/main/conf.d/95-listen.conf":
          "# Managed by the Dokkr agent.\nlisten_addresses = 'localhost,10.0.0.2'\n",
      },
    });
    await runCommand(ctx, {
      type: "applyAccessConfig",
      privateNetworkCidr: "10.0.0.0/16",
      publicAccess: false,
      allowedCidrs: [],
      restart: false,
    });
    expect(lines()).toContain("systemctl reload postgresql@17-main");
  });

  it("grows the filesystem and upgrades minor versions", async () => {
    const { ctx, lines } = createTestContext();
    await runCommand(ctx, { type: "resizeFilesystem" });
    await runCommand(ctx, { type: "minorUpgrade" });
    expect(lines()).toContain("resize2fs /dev/disk/by-id/scsi-0HC_Volume_7");
    expect(lines()).toContain(
      "apt-get install -y -q --only-upgrade postgresql-17 postgresql-client-17",
    );
  });

  it("refuses commands outside its mode", async () => {
    const database = createTestContext();
    await expect(
      runCommand(database.ctx, {
        type: "testRestore",
        urls: "https://s3.test/part00",
        passphrase: "p",
      }),
    ).rejects.toThrow(/not allowed/);
    const worker = createTestContext({ config: { mode: "test-restore" } });
    await expect(runCommand(worker.ctx, { type: "restart" })).rejects.toThrow(
      /not allowed/,
    );
    expect(worker.calls).toHaveLength(0);
  });
});
