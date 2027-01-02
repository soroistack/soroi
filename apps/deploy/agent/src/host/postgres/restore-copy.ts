import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import {
  CONTAINER_LABEL,
  CONTAINER_PATHS,
  createOwnedDatabaseStatement,
  databaseSizeQuery,
  dropDatabaseStatement,
  HOST_PATHS,
  lockDatabaseStatement,
  PGBACKREST_CONFIG,
  POSTGRES_CONTAINER,
  POSTGRES_UID,
  renderRestorePgHba,
  renderRestorePostgresConf,
  RESTORE_CONTAINER,
  RESTORED_DATABASES_QUERY,
  STANZA,
} from "~/features/app-databases/engine/shared-postgres";
import { restoreArgs } from "~/features/databases/engines/postgres/pgbackrest";
import { databaseExistsQuery } from "~/features/databases/engines/postgres/sql";

import type { PgCtx } from "./postgres-exec";
import { runChecked } from "../../run-process";
import { hasBackupConfig } from "./postgres-backups";
import {
  containerPsql,
  containerPsqlValue,
  inspectContainer,
  ownedDirectory,
  writeOwned,
} from "./postgres-exec";
import { ensureImage } from "./postgres-instance";

type Command<T extends HostCommand["type"]> = Extract<HostCommand, { type: T }>;

const RESTORE_TIMEOUT_MS = 12 * 60 * 60 * 1000;
const COPY_TIMEOUT_MS = 6 * 60 * 60 * 1000;

// pgBackRest logs "restore backup set <label>" at info level.
function restoredBackupLabel(output: string) {
  return (
    /restore backup set (\S+)/.exec(output)?.[1]?.replace(/,$/, "") ?? null
  );
}

async function removeRestore(ctx: PgCtx) {
  await ctx.run("docker", ["rm", "--force", RESTORE_CONTAINER]);
  await ctx.run("docker", ["rm", "--force", `${RESTORE_CONTAINER}-prep`]);
  await ctx.files.remove(`${HOST_PATHS.root}/restore`);
}

// Restore the copy runs on the default bridge network: it fetches WAL from object storage,
// and no app network reaches it.
export function restoreRunArgs(input: { image: string; memoryMb: number }) {
  return [
    "run",
    "--detach",
    "--name",
    RESTORE_CONTAINER,
    "--network",
    "bridge",
    "--restart",
    "no",
    "--memory",
    `${input.memoryMb}m`,
    "--memory-swap",
    `${input.memoryMb}m`,
    "--shm-size",
    "64m",
    "--security-opt",
    "no-new-privileges",
    "--label",
    `${CONTAINER_LABEL}=restore`,
    "--env",
    `PGDATA=${CONTAINER_PATHS.data}`,
    "--volume",
    `${HOST_PATHS.restoreData}:${CONTAINER_PATHS.data}`,
    "--volume",
    `${HOST_PATHS.restoreConf}:${CONTAINER_PATHS.conf}:ro`,
    "--volume",
    `${HOST_PATHS.pgbackrest}:${CONTAINER_PATHS.pgbackrest}:ro`,
    "--volume",
    `${HOST_PATHS.transfer}:${CONTAINER_PATHS.transfer}`,
    input.image,
    "postgres",
    "-c",
    `config_file=${CONTAINER_PATHS.conf}/postgresql.conf`,
  ];
}

async function waitForRestoredCopy(ctx: PgCtx) {
  const deadline = ctx.now().getTime() + RESTORE_TIMEOUT_MS;
  for (let attempt = 0; ctx.now().getTime() < deadline; attempt += 1) {
    const result = await ctx.run(
      "docker",
      [
        "exec",
        "--interactive",
        "--user",
        "postgres",
        RESTORE_CONTAINER,
        "psql",
        "-X",
        "-q",
        "-A",
        "-t",
        "-d",
        "postgres",
      ],
      { input: "SELECT pg_is_in_recovery();\n" },
    );
    if (result.code === 0 && result.stdout.trim() === "f") return;
    if (attempt % 6 === 5) {
      const state = await inspectContainer(ctx, RESTORE_CONTAINER);
      if (!state?.running) {
        const logs = await ctx.run("docker", [
          "logs",
          "--tail",
          "20",
          RESTORE_CONTAINER,
        ]);
        throw new Error(
          `The restored copy stopped during recovery: ${(logs.stderr || logs.stdout).trim().slice(-1500)}`,
        );
      }
    }
    await ctx.sleep(5000);
  }
  throw new Error("Recovery did not finish in time.");
}

// Restores the server's backups into the side container. The live instance keeps running.
export async function restorePostgresCopy(
  ctx: PgCtx & { resources: () => { memoryBytes: number; cpus: number } },
  command: Command<"restorePostgresCopy">,
): Promise<HostCommandOutput> {
  if (!(await hasBackupConfig(ctx))) {
    throw new Error("This server has no backup storage to restore from.");
  }
  await removeRestore(ctx);
  await runChecked(ctx.run, "install", [
    "-d",
    "-m",
    "0700",
    "-o",
    "root",
    "-g",
    "root",
    `${HOST_PATHS.root}/restore`,
  ]);
  await ownedDirectory(ctx, HOST_PATHS.restoreData);
  await ownedDirectory(ctx, HOST_PATHS.restoreConf);
  await ownedDirectory(ctx, HOST_PATHS.transfer);
  await writeOwned(
    ctx,
    `${HOST_PATHS.restoreConf}/postgresql.conf`,
    renderRestorePostgresConf({
      memoryMb: command.memoryMb,
      cores: ctx.resources().cpus,
    }),
  );
  await writeOwned(
    ctx,
    `${HOST_PATHS.restoreConf}/pg_hba.conf`,
    renderRestorePgHba(),
  );
  const image = await ensureImage(ctx, command.version);
  const restored = await runChecked(
    ctx.run,
    "docker",
    [
      "run",
      "--rm",
      "--name",
      `${RESTORE_CONTAINER}-prep`,
      "--user",
      `${POSTGRES_UID}:${POSTGRES_UID}`,
      "--network",
      "bridge",
      "--volume",
      `${HOST_PATHS.restoreData}:${CONTAINER_PATHS.data}`,
      "--volume",
      `${HOST_PATHS.pgbackrest}:${CONTAINER_PATHS.pgbackrest}:ro`,
      image,
      "pgbackrest",
      ...restoreArgs({
        stanza: STANZA,
        configPath: PGBACKREST_CONFIG,
        pgDataPath: CONTAINER_PATHS.data,
        target: command.target,
      }),
    ],
    { timeoutMs: RESTORE_TIMEOUT_MS },
  );
  await runChecked(
    ctx.run,
    "docker",
    restoreRunArgs({ image, memoryMb: command.memoryMb }),
  );
  await waitForRestoredCopy(ctx);
  const rows = await containerPsql(ctx, RESTORED_DATABASES_QUERY, {
    container: RESTORE_CONTAINER,
  });
  return {
    kind: "postgresRestore",
    restoredBackup: restoredBackupLabel(
      `${restored.stdout}\n${restored.stderr}`,
    ),
    databases: rows.flatMap(([name, size]) =>
      name ? [{ name, sizeBytes: Number(size ?? 0) || 0 }] : [],
    ),
  };
}

// pg_dump in the restored copy, pg_restore into a new database on the live instance.
// The dump file passes through a directory both containers mount. It is always deleted.
export async function copyDatabaseFromRestore(
  ctx: PgCtx,
  command: Command<"copyDatabaseFromRestore">,
): Promise<HostCommandOutput> {
  const restore = await inspectContainer(ctx, RESTORE_CONTAINER);
  if (!restore?.running) throw new Error("The restored copy is not running.");
  const taken = await containerPsqlValue(
    ctx,
    databaseExistsQuery(command.database),
  );
  if (taken !== "0") {
    throw new Error(`Database "${command.database}" already exists.`);
  }
  const file = `${command.database}.dump`;
  let created = false;
  try {
    await runChecked(
      ctx.run,
      "docker",
      [
        "exec",
        "--user",
        "postgres",
        RESTORE_CONTAINER,
        "pg_dump",
        "--format=custom",
        "--no-owner",
        "--no-privileges",
        `--file=${CONTAINER_PATHS.transfer}/${file}`,
        `--dbname=${command.source}`,
      ],
      { timeoutMs: COPY_TIMEOUT_MS },
    );
    await containerPsql(
      ctx,
      createOwnedDatabaseStatement(command.database, command.owner),
    );
    created = true;
    await containerPsql(ctx, lockDatabaseStatement(command.database));
    await runChecked(
      ctx.run,
      "docker",
      [
        "exec",
        "--user",
        "postgres",
        POSTGRES_CONTAINER,
        "pg_restore",
        "--no-owner",
        "--no-privileges",
        "--exit-on-error",
        `--role=${command.owner}`,
        `--dbname=${command.database}`,
        `${CONTAINER_PATHS.transfer}/${file}`,
      ],
      { timeoutMs: COPY_TIMEOUT_MS },
    );
    const size = await containerPsqlValue(
      ctx,
      databaseSizeQuery(command.database),
    );
    return { kind: "postgresCopy", sizeBytes: Number(size ?? 0) || 0 };
  } catch (error) {
    if (created) {
      await containerPsql(ctx, dropDatabaseStatement(command.database)).catch(
        () => undefined,
      );
    }
    throw error;
  } finally {
    await ctx.files.remove(`${HOST_PATHS.transfer}/${file}`);
  }
}

export async function dropPostgresRestore(
  ctx: PgCtx,
): Promise<HostCommandOutput> {
  await removeRestore(ctx);
  return { kind: "none" };
}
