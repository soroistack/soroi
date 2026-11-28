import type {
  AgentCommand,
  CommandOutput,
  RestoreTarget,
  TestRestoreCheck,
} from "~/features/databases/agent-protocol";
import { restoreArgs } from "~/features/databases/engines/postgres/pgbackrest";
import {
  countRowsQuery,
  METRICS_QUERIES,
  sentinelCheckQuery,
} from "~/features/databases/engines/postgres/sql";

import type { AgentContext } from "./agent-context";
import { binDir } from "./cluster";
import { psql } from "./psql";
import { restoredBackupLabel, waitForPromotion } from "./restore";
import { redactText, runChecked, tail } from "./run-process";

export const TEST_RESTORE_ROOT = "/var/lib/dokkr-restore";
export const TEST_SOURCE_CONFIG_PATH = "/etc/pgbackrest/test-source.conf";
const MAX_TABLE_COUNTS = 2000;

// The restored data directory has no postgresql.conf: Debian keeps it in /etc. The worker writes its own.
// No archiving, no network: the copy must never write into the source repository or take connections.
export function workerPostgresConf(input: { port: number; socketDir: string }) {
  return [
    "listen_addresses = ''",
    `port = ${input.port}`,
    `unix_socket_directories = '${input.socketDir}'`,
    "archive_mode = off",
    "max_connections = 20",
    "shared_buffers = 128MB",
    "",
  ].join("\n");
}

async function asPostgres(
  ctx: AgentContext,
  program: string,
  args: string[],
  redact: string[] = [],
) {
  return runChecked(
    ctx.run,
    "runuser",
    ["-u", "postgres", "--", program, ...args],
    {
      redact,
      timeoutMs: 12 * 60 * 60 * 1000,
    },
  );
}

async function sentinelOf(
  ctx: AgentContext,
  connection: { host: string; port: number; binDir: string },
) {
  try {
    const [row] = await psql(ctx, sentinelCheckQuery(), connection);
    if (!row) return null;
    const [rows, maxSeq, maxWrittenAt, gapless, checksumsOk] = row;
    return {
      rows: Number(rows ?? 0),
      maxSeq: maxSeq ? Number(maxSeq) : null,
      maxWrittenAt:
        maxWrittenAt === undefined || maxWrittenAt === "" ? null : maxWrittenAt,
      gapless: gapless === "t",
      checksumsOk: checksumsOk === "t",
    };
  } catch {
    // Databases created before the agent wrote its first sentinel have no table.
    return null;
  }
}

async function tableCountsOf(
  ctx: AgentContext,
  connection: { host: string; port: number; binDir: string },
) {
  const databases = (await psql(ctx, METRICS_QUERIES.databases, connection))
    .map(([name]) => name ?? "")
    .filter((name) => name !== "" && name !== "template1");
  const counts: TestRestoreCheck["tableCounts"] = [];
  for (const database of databases) {
    const tables = await psql(ctx, METRICS_QUERIES.userTables, {
      ...connection,
      database,
    });
    for (const [schema, table] of tables) {
      if (!schema || !table || counts.length >= MAX_TABLE_COUNTS) continue;
      const [row] = await psql(ctx, countRowsQuery(schema, table), {
        ...connection,
        database,
      });
      counts.push({
        database,
        table: `${schema}.${table}`,
        rows: Number(row?.[0] ?? 0),
      });
    }
  }
  return counts;
}

async function checkTarget(
  ctx: AgentContext,
  input: {
    name: string;
    target: RestoreTarget;
    index: number;
    stanza: string;
    redact: string[];
  },
): Promise<TestRestoreCheck> {
  const started = ctx.now().getTime();
  const dir = `${TEST_RESTORE_ROOT}/${input.index}`;
  const socketDir = `${TEST_RESTORE_ROOT}/${input.index}-socket`;
  const port = 5433 + input.index;
  const bin = binDir(ctx);
  const connection = { host: socketDir, port, binDir: bin };
  const base = {
    name: input.name,
    target: input.target,
    restoredBackup: null,
    amcheckOk: false,
    amcheckOutput: "",
    sentinel: null,
    tableCounts: [],
  };
  try {
    await ctx.files.remove(dir);
    await ctx.files.remove(socketDir);
    await runChecked(ctx.run, "install", [
      "-d",
      "-o",
      "postgres",
      "-g",
      "postgres",
      "-m",
      "0700",
      dir,
      socketDir,
    ]);
    const restored = await asPostgres(
      ctx,
      "pgbackrest",
      restoreArgs({
        stanza: input.stanza,
        configPath: TEST_SOURCE_CONFIG_PATH,
        pgDataPath: dir,
        target: input.target,
      }),
      input.redact,
    );
    const restoredBackup = restoredBackupLabel(
      `${restored.stdout}\n${restored.stderr}`,
    );
    await ctx.files.write(
      `${dir}/postgresql.conf`,
      workerPostgresConf({ port, socketDir }),
      0o600,
    );
    await ctx.files.write(
      `${dir}/pg_hba.conf`,
      "local all postgres peer\n",
      0o600,
    );
    await ctx.files.write(`${dir}/pg_ident.conf`, "", 0o600);
    await runChecked(ctx.run, "chown", [
      "postgres:postgres",
      `${dir}/postgresql.conf`,
      `${dir}/pg_hba.conf`,
      `${dir}/pg_ident.conf`,
    ]);
    await asPostgres(ctx, `${bin}/pg_ctl`, [
      "-D",
      dir,
      "-l",
      `${dir}/dokkr-startup.log`,
      "-W",
      "start",
    ]);
    await waitForPromotion(ctx, connection);

    const amcheck = await ctx.run(
      "runuser",
      [
        "-u",
        "postgres",
        "--",
        `${bin}/pg_amcheck`,
        "-h",
        socketDir,
        "-p",
        String(port),
        "--all",
        "--install-missing",
      ],
      { timeoutMs: 6 * 60 * 60 * 1000 },
    );
    const sentinel = await sentinelOf(ctx, connection);
    const tableCounts = await tableCountsOf(ctx, connection);
    const amcheckOk = amcheck.code === 0;
    const sentinelOk =
      sentinel === null || (sentinel.gapless && sentinel.checksumsOk);
    return {
      ...base,
      ok: amcheckOk && sentinelOk,
      error: amcheckOk
        ? sentinelOk
          ? null
          : "The sentinel table has gaps or wrong checksums."
        : "pg_amcheck found corruption.",
      restoredBackup,
      amcheckOk,
      amcheckOutput: tail(
        redactText(`${amcheck.stdout}\n${amcheck.stderr}`, input.redact),
        20,
      ),
      sentinel,
      tableCounts,
      durationMs: ctx.now().getTime() - started,
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      error: redactText(
        error instanceof Error ? error.message : String(error),
        input.redact,
      ).slice(0, 4000),
      durationMs: ctx.now().getTime() - started,
    };
  } finally {
    await ctx
      .run("runuser", [
        "-u",
        "postgres",
        "--",
        `${bin}/pg_ctl`,
        "-D",
        dir,
        "-m",
        "immediate",
        "stop",
      ])
      .catch(() => null);
    await ctx.files.remove(dir);
    await ctx.files.remove(socketDir);
  }
}

// Restores each target into a scratch cluster on this worker and checks it. Dokkr deletes the worker afterwards.
export async function runTestRestore(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "testRestore" }>,
): Promise<CommandOutput> {
  const redact = [command.sourceRepoConfig];
  await ctx.files.write(
    TEST_SOURCE_CONFIG_PATH,
    command.sourceRepoConfig,
    0o600,
  );
  try {
    await runChecked(ctx.run, "chown", [
      "postgres:postgres",
      TEST_SOURCE_CONFIG_PATH,
    ]);
    const checks: TestRestoreCheck[] = [];
    for (const [index, entry] of command.targets.entries()) {
      checks.push(
        await checkTarget(ctx, {
          name: entry.name,
          target: entry.target,
          index,
          stanza: command.sourceStanza,
          redact,
        }),
      );
    }
    return { kind: "testRestore", checks };
  } finally {
    await ctx.files.remove(TEST_SOURCE_CONFIG_PATH);
  }
}
