import { describe, expect, it } from "vitest";
import {
  accessEnvKeyProblem,
  accessRoleProblem,
  canMoveRestore,
  databaseAccessUrl,
  databaseEnv,
  databaseNameFor,
  defaultPostgresMemoryMb,
  nextScheduledBackup,
  postgresHeadroom,
  restoreCopyInput,
  restoredCopyName,
  databaseAppSettings,
  shareDatabaseInput,
  tunnelSnippets,
} from "~/features/app-databases/app-databases";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-10-30T12:00:00Z");

function ago(ms: number) {
  return new Date(NOW.getTime() - ms).toISOString();
}

describe("shared Postgres memory", () => {
  it("defaults to an eighth of the server, between 256 MB and 2 GB", () => {
    expect(defaultPostgresMemoryMb(4096)).toBe(512);
    expect(defaultPostgresMemoryMb(2048)).toBe(256);
    expect(defaultPostgresMemoryMb(1024)).toBe(256);
    expect(defaultPostgresMemoryMb(8192)).toBe(1024);
    expect(defaultPostgresMemoryMb(65_536)).toBe(2048);
  });

  it("counts measured app memory, else the limit, plus the system and Postgres", () => {
    const headroom = postgresHeadroom({
      serverMemoryMb: 4096,
      apps: [
        { memoryLimitMb: 512, usedMb: 180 },
        { memoryLimitMb: 512, usedMb: null },
      ],
      postgresMb: 512,
    });
    expect(headroom).toMatchObject({
      appsMb: 692,
      systemMb: 512,
      freeMb: 4096 - 512 - 692 - 512,
      fits: true,
    });
  });

  it("does not fit when the apps already fill the server", () => {
    const headroom = postgresHeadroom({
      serverMemoryMb: 2048,
      apps: [{ memoryLimitMb: 1024, usedMb: 1300 }],
      postgresMb: 256,
      restoreMb: 256,
    });
    expect(headroom.fits).toBe(false);
    expect(headroom.freeMb).toBe(2048 - 512 - 1300 - 256 - 256);
  });
});

describe("restore state machine", () => {
  it("moves restoring → ready → dropping → dropped only", () => {
    expect(canMoveRestore("restoring", "ready")).toBe(true);
    expect(canMoveRestore("restoring", "failed")).toBe(true);
    expect(canMoveRestore("ready", "dropping")).toBe(true);
    expect(canMoveRestore("dropping", "dropped")).toBe(true);
    expect(canMoveRestore("failed", "dropped")).toBe(true);
    expect(canMoveRestore("restoring", "dropped")).toBe(false);
    expect(canMoveRestore("ready", "restoring")).toBe(false);
    expect(canMoveRestore("dropped", "ready")).toBe(false);
    expect(canMoveRestore("ready", "ready")).toBe(false);
  });

  it("restores to a time or a backup, not both", () => {
    const instanceId = "11111111-1111-4111-8111-111111111111";
    expect(
      restoreCopyInput.safeParse({
        instanceId,
        targetTime: "2026-10-30T10:00:00Z",
        backupLabel: "20261030-020000F",
      }).success,
    ).toBe(false);
    expect(
      restoreCopyInput.safeParse({ instanceId, backupLabel: "nope" }).success,
    ).toBe(false);
    expect(restoreCopyInput.safeParse({ instanceId }).success).toBe(true);
  });
});

describe("names", () => {
  it("turns an app slug into a safe database and role name", () => {
    expect(databaseNameFor("shop", new Set())).toBe("shop");
    expect(databaseNameFor("my-shop", new Set())).toBe("my_shop");
    expect(databaseNameFor("3d-print", new Set())).toBe("app_3d_print");
    expect(databaseNameFor("postgres", new Set())).toBe("app_postgres");
    expect(databaseNameFor("pg-admin", new Set())).toBe("app_pg_admin");
    expect(databaseNameFor("shop", new Set(["shop", "shop_2"]))).toBe("shop_3");
  });

  it("names a restored copy after the source and the day", () => {
    expect(restoredCopyName("shop", NOW, new Set())).toBe(
      "shop_restored_20261030",
    );
    expect(
      restoredCopyName("shop", NOW, new Set(["shop_restored_20261030"])),
    ).toBe("shop_restored_20261030_2");
    expect(restoredCopyName("a".repeat(63), NOW, new Set()).length).toBe(50);
  });
});

describe("connection details", () => {
  it("points apps at the container on the dokkr network", () => {
    const env = databaseEnv({
      database: "shop",
      role: "shop",
      password: "p@ss/word",
    });
    expect(env).toEqual({
      DATABASE_URL: "postgresql://shop:p%40ss%2Fword@dokkr-postgres:5432/shop",
      PGHOST: "dokkr-postgres",
      PGPORT: "5432",
      PGDATABASE: "shop",
      PGUSER: "shop",
      PGPASSWORD: "p@ss/word",
    });
  });

  it("tunnels to the server's socket over SSH, without a password in the snippet", () => {
    const snippets = tunnelSnippets({
      serverIp: "203.0.113.7",
      database: "shop",
      role: "shop",
    });
    expect(snippets.ssh).toBe(
      "ssh -N -L 15432:/var/lib/dokkr/postgres/run/.s.PGSQL.5432 root@203.0.113.7",
    );
    expect(snippets.psql).toBe('psql "postgresql://shop@localhost:15432/shop"');
    expect(snippets.url).toContain("PASSWORD");
  });
});

describe("backup schedule", () => {
  const full = (at: string) => ({
    type: "full" as const,
    stoppedAt: at,
    error: false,
  });
  const diff = (at: string) => ({
    type: "diff" as const,
    stoppedAt: at,
    error: false,
  });

  it("takes a full backup when there is none or the last is a week old", () => {
    expect(nextScheduledBackup([], NOW)).toBe("full");
    expect(nextScheduledBackup([full(ago(8 * DAY))], NOW)).toBe("full");
    expect(
      nextScheduledBackup(
        [{ ...full(ago(DAY)), error: true }, diff(ago(DAY / 2))],
        NOW,
      ),
    ).toBe("full");
  });

  it("takes a diff once a day between full backups", () => {
    expect(nextScheduledBackup([full(ago(3 * DAY))], NOW)).toBe("diff");
    expect(
      nextScheduledBackup(
        [full(ago(3 * DAY)), diff(ago(2 * 60 * 60 * 1000))],
        NOW,
      ),
    ).toBeNull();
  });
});

describe("databaseAppSettings", () => {
  it("connects over SSH to the loopback port the agent publishes", () => {
    expect(
      databaseAppSettings({
        serverIp: "203.0.113.7",
        database: "shop",
        role: "shop",
      }),
    ).toEqual({
      sshHost: "203.0.113.7",
      sshUser: "root",
      host: "127.0.0.1",
      port: 15432,
      database: "shop",
      user: "shop",
    });
  });
});

describe("access to another app's database", () => {
  const ids = {
    appId: "11111111-1111-4111-8111-111111111111",
    fromAppId: "22222222-2222-4222-8222-222222222222",
  };

  it("defaults to DATABASE_URL and CONNECT only", () => {
    expect(shareDatabaseInput.parse(ids)).toEqual({
      ...ids,
      envKey: "DATABASE_URL",
      allowCreate: false,
    });
    expect(
      shareDatabaseInput.safeParse({ ...ids, envKey: "database-url" }).success,
    ).toBe(false);
    expect(
      shareDatabaseInput.safeParse({ ...ids, role: 'x"; DROP ROLE y; --' })
        .success,
    ).toBe(false);
  });

  it("refuses Postgres's own role names", () => {
    expect(accessRoleProblem("postgres")).toMatch(/reserved/);
    expect(accessRoleProblem("pg_read_all_data")).toMatch(/reserved/);
    expect(accessRoleProblem("soroi_posts")).toBeNull();
  });

  it("keeps the URL out of PG* and out of the app's own database keys", () => {
    expect(accessEnvKeyProblem("PGPASSWORD", false)).toMatch(/psql/);
    expect(accessEnvKeyProblem("DATABASE_URL", true)).toMatch(/own database/);
    expect(accessEnvKeyProblem("DATABASE_URL", false)).toBeNull();
    expect(accessEnvKeyProblem("POSTGRES_URL", true)).toBeNull();
  });

  it("builds the same URL as the app's own database env", () => {
    const input = {
      database: "account",
      role: "soroi_posts",
      password: "p@ss/w",
    };
    expect(databaseAccessUrl(input)).toBe(databaseEnv(input).DATABASE_URL);
    expect(databaseAccessUrl(input)).toBe(
      "postgresql://soroi_posts:p%40ss%2Fw@dokkr-postgres:5432/account",
    );
  });
});
