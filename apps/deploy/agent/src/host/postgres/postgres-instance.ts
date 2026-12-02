import { createHash } from "node:crypto";
import type {
  HostCommand,
  HostCommandOutput,
  PostgresBackupRepo,
} from "~/features/apps/host-protocol";
import {
  CONTAINER_LABEL,
  CONTAINER_PATHS,
  HOST_PATHS,
  imageRecipe,
  LOCK_DOWN_STATEMENTS,
  repoLoginFiles,
  POSTGRES_CONTAINER,
  RESTORE_CONTAINER,
  POSTGRES_UID,
  postgresImage,
  renderSharedPostgresConf,
  SHARED_POSTGRES_HOST_PORT,
  SHARED_POSTGRES_PORT,
  SPEC_LABEL,
  STANZA,
  USER_DATABASES_QUERY,
} from "~/features/app-databases/engine/shared-postgres";
import { DOCKER_NETWORK } from "~/features/apps/engine/host-runtime";
import {
  parsePgbackrestInfo,
  renderPgbackrestConfig,
} from "~/features/databases/engines/postgres/pgbackrest";

import type { HostContext } from "../host-context";
import type { PgCtx } from "./postgres-exec";
import { runChecked } from "../../run-process";
import { readBackupInfo } from "./postgres-backups";
import {
  containerPsql,
  containerPsqlValue,
  inspectContainer,
  ownedDirectory,
  pgbackrest,
  waitUntilReady,
  writeOwned,
} from "./postgres-exec";
import {
  joinNetwork,
  postgresAppNetworks,
  writeSharedPgHba,
} from "./postgres-network";
import { ensureRepoLogin, removeRepoLogin } from "./repo-login";

type EnsurePostgres = Extract<HostCommand, { type: "ensurePostgres" }>;

export const RECIPE_LABEL = "dokkr.recipe";
const START_TIMEOUT_MS = 5 * 60 * 1000;
const BUILD_TIMEOUT_MS = 20 * 60 * 1000;
const BACKUP_TIMEOUT_MS = 2 * 60 * 60 * 1000;

function shortHash(text: string) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function recipeHash(version: string) {
  return shortHash(imageRecipe(version));
}

// The run arguments with their spec label. The container is recreated when the spec changes.
function specifiedRunArgs(input: {
  version: string;
  image: string;
  memoryMb: number;
}) {
  const spec = shortHash(
    JSON.stringify([
      imageRecipe(input.version),
      postgresRunArgs({
        image: input.image,
        memoryMb: input.memoryMb,
        spec: "",
      }),
    ]),
  );
  return {
    spec,
    args: postgresRunArgs({
      image: input.image,
      memoryMb: input.memoryMb,
      spec,
    }),
  };
}

async function imageIdOf(ctx: PgCtx, image: string) {
  const result = await ctx.run("docker", [
    "image",
    "inspect",
    "--format",
    "{{.Id}}",
    image,
  ]);
  return result.code === 0 ? result.stdout.trim() : null;
}

// Builds dokkr/postgres:<version> when it is missing or its recipe changed, and on refresh, so a
// new postgres:<version> minor release comes in. The Dockerfile goes through stdin, so the build
// has no context directory.
export async function ensureImage(
  ctx: PgCtx,
  version: string,
  refresh = false,
) {
  const image = postgresImage(version);
  const recipe = imageRecipe(version);
  const hash = recipeHash(version);
  const current = await ctx.run("docker", [
    "image",
    "inspect",
    "--format",
    `{{index .Config.Labels "${RECIPE_LABEL}"}}`,
    image,
  ]);
  if (!refresh && current.code === 0 && current.stdout.trim() === hash) {
    return image;
  }
  ctx.log(`Building ${image}`);
  await runChecked(
    ctx.run,
    "docker",
    [
      "build",
      "--pull",
      "--tag",
      image,
      "--label",
      `${RECIPE_LABEL}=${hash}`,
      "-",
    ],
    { input: recipe, timeoutMs: BUILD_TIMEOUT_MS },
  );
  return image;
}

// pgBackRest runs in the containers, so the key and known_hosts paths are the container's.
export function repoSettingsOf(backup: PostgresBackupRepo) {
  const files = repoLoginFiles("container");
  return {
    type: "sftp" as const,
    host: backup.host,
    port: backup.port,
    user: backup.user,
    privateKeyFile: files.privateKey,
    publicKeyFile: files.publicKey,
    knownHostsFile: files.knownHosts,
    path: backup.path,
    cipherPass: backup.cipherPass,
    retention: { type: "time" as const, days: backup.retentionDays },
  };
}

export function backupSecrets(backup: PostgresBackupRepo | null) {
  return backup ? [backup.password, backup.cipherPass] : [];
}

// Published on 127.0.0.1 only: the internet never reaches it, SSH connections to the server do.
export function postgresRunArgs(input: {
  image: string;
  memoryMb: number;
  spec: string;
}) {
  return [
    "run",
    "--detach",
    "--name",
    POSTGRES_CONTAINER,
    "--network",
    DOCKER_NETWORK,
    "--publish",
    `127.0.0.1:${SHARED_POSTGRES_HOST_PORT}:${SHARED_POSTGRES_PORT}`,
    "--restart",
    "unless-stopped",
    "--memory",
    `${input.memoryMb}m`,
    "--memory-swap",
    `${input.memoryMb}m`,
    "--shm-size",
    "128m",
    "--security-opt",
    "no-new-privileges",
    "--label",
    `${CONTAINER_LABEL}=main`,
    "--label",
    `${SPEC_LABEL}=${input.spec}`,
    "--env",
    `PGDATA=${CONTAINER_PATHS.data}`,
    "--volume",
    `${HOST_PATHS.data}:${CONTAINER_PATHS.data}`,
    "--volume",
    `${HOST_PATHS.conf}:${CONTAINER_PATHS.conf}:ro`,
    "--volume",
    `${HOST_PATHS.pgbackrest}:${CONTAINER_PATHS.pgbackrest}:ro`,
    "--volume",
    `${HOST_PATHS.socket}:${CONTAINER_PATHS.socket}`,
    "--volume",
    `${HOST_PATHS.transfer}:${CONTAINER_PATHS.transfer}:ro`,
    input.image,
    "postgres",
    "-c",
    `config_file=${CONTAINER_PATHS.conf}/postgresql.conf`,
  ];
}

// An empty data directory gets a cluster without a superuser password: the superuser logs in only over the socket.
async function initCluster(ctx: PgCtx, image: string) {
  await runChecked(
    ctx.run,
    "docker",
    [
      "run",
      "--rm",
      "--user",
      `${POSTGRES_UID}:${POSTGRES_UID}`,
      "--network",
      "none",
      "--volume",
      `${HOST_PATHS.data}:${CONTAINER_PATHS.data}`,
      image,
      "initdb",
      "--username=postgres",
      "--auth-local=peer",
      "--auth-host=scram-sha-256",
      "--encoding=UTF8",
      "--locale=C.UTF-8",
      `--pgdata=${CONTAINER_PATHS.data}`,
    ],
    { timeoutMs: START_TIMEOUT_MS },
  );
}

// Starts or updates the shared Postgres. Every step is safe to repeat, so Dokkr may send it again.
export async function ensurePostgres(
  ctx: PgCtx &
    Pick<HostContext, "askpassPath"> & {
      resources: () => { memoryBytes: number; cpus: number };
    },
  command: EnsurePostgres,
): Promise<HostCommandOutput> {
  const redact = backupSecrets(command.backup);
  await runChecked(ctx.run, "install", [
    "-d",
    "-m",
    "0700",
    "-o",
    "root",
    "-g",
    "root",
    HOST_PATHS.root,
  ]);
  for (const dir of [
    HOST_PATHS.data,
    HOST_PATHS.conf,
    HOST_PATHS.pgbackrest,
    HOST_PATHS.socket,
    HOST_PATHS.transfer,
  ]) {
    await ownedDirectory(ctx, dir);
  }

  const existing = (
    await ctx.files.read(`${HOST_PATHS.data}/PG_VERSION`)
  )?.trim();
  if (existing && existing !== command.version) {
    throw new Error(
      `The data directory holds Postgres ${existing}. Soroi Deploy does not change the major version in place.`,
    );
  }
  const refresh = command.refreshImage === true;
  const imageBefore = refresh
    ? await imageIdOf(ctx, postgresImage(command.version))
    : null;
  const image = await ensureImage(ctx, command.version, refresh);
  const imageChanged = refresh && imageBefore !== (await imageIdOf(ctx, image));

  await writeOwned(
    ctx,
    `${HOST_PATHS.conf}/postgresql.conf`,
    renderSharedPostgresConf({
      memoryMb: command.memoryMb,
      cores: ctx.resources().cpus,
      archive: command.backup !== null,
    }),
  );
  await writeSharedPgHba(ctx);
  const pgbackrestPath = `${HOST_PATHS.pgbackrest}/pgbackrest.conf`;
  if (command.backup) {
    await writeOwned(
      ctx,
      pgbackrestPath,
      renderPgbackrestConfig({
        repo: repoSettingsOf(command.backup),
        stanza: STANZA,
        pgDataPath: CONTAINER_PATHS.data,
        pgSocketPath: CONTAINER_PATHS.socket,
        processMax: 1,
        archiveAsync: false,
        logPath: null,
      }),
    );
  } else {
    await ctx.files.remove(pgbackrestPath);
    await removeRepoLogin(ctx);
  }

  if (!existing) await initCluster(ctx, image);

  const { spec, args } = specifiedRunArgs({
    version: command.version,
    image,
    memoryMb: command.memoryMb,
  });
  const state = await inspectContainer(ctx, POSTGRES_CONTAINER);
  if (state?.running && state.spec === spec && !imageChanged) {
    await containerPsql(ctx, "SELECT pg_reload_conf()");
  } else {
    // A new container starts on the "dokkr" network only. It joins the app networks the old one was on.
    const appNetworks = state ? await postgresAppNetworks(ctx) : [];
    if (state) {
      if (imageChanged) {
        ctx.log(`Restarting ${POSTGRES_CONTAINER} on the patched image`);
      }
      await ctx.run("docker", ["stop", "--time", "60", POSTGRES_CONTAINER], {
        timeoutMs: 120_000,
      });
      await ctx.run("docker", ["rm", "--force", POSTGRES_CONTAINER]);
    }
    await runChecked(ctx.run, "docker", args, { timeoutMs: START_TIMEOUT_MS });
    for (const network of appNetworks) {
      await joinNetwork(ctx, network);
    }
  }
  await waitUntilReady(ctx, POSTGRES_CONTAINER, START_TIMEOUT_MS);
  await containerPsql(ctx, LOCK_DOWN_STATEMENTS.join(";\n"));
  if (command.backup) {
    await ensureRepoLogin(ctx, command.backup);
    // On a new repository, e.g. after the move from Object Storage, this creates the stanza
    // and the check below takes a fresh full backup.
    await pgbackrest(ctx, ["stanza-create"], {
      redact,
      timeoutMs: START_TIMEOUT_MS,
    });
    // Point-in-time restore needs a full backup to start from. A new instance is small, so it is quick.
    const info = parsePgbackrestInfo(await readBackupInfo(ctx), STANZA);
    if (!info || info.backups.length === 0) {
      await pgbackrest(ctx, ["--type=full", "backup"], {
        redact,
        timeoutMs: BACKUP_TIMEOUT_MS,
      });
    }
  }
  const version =
    (await containerPsqlValue(ctx, "SHOW server_version")) ?? command.version;
  return { kind: "postgres", version };
}

// Stops the shared Postgres and deletes its data, config and backup login. A running instance
// that still holds a database refuses, so a stale command never deletes an app's data.
// The image stays: a later instance starts faster with it.
export async function removePostgres(ctx: PgCtx): Promise<HostCommandOutput> {
  const state = await inspectContainer(ctx, POSTGRES_CONTAINER);
  if (state?.running) {
    const rows = await containerPsql(ctx, USER_DATABASES_QUERY);
    const names = rows.flatMap(([name]) => (name ? [name] : []));
    if (names.length > 0) {
      throw new Error(
        `The shared Postgres still holds ${names.length === 1 ? "database" : "databases"} ${names.join(", ")}. Nothing was removed.`,
      );
    }
  }
  await ctx.run("docker", ["rm", "--force", RESTORE_CONTAINER]);
  await ctx.run("docker", ["rm", "--force", `${RESTORE_CONTAINER}-prep`]);
  if (state) {
    await ctx.run("docker", ["stop", "--time", "60", POSTGRES_CONTAINER], {
      timeoutMs: 120_000,
    });
    await runChecked(ctx.run, "docker", ["rm", "--force", POSTGRES_CONTAINER]);
  }
  await ctx.files.remove(HOST_PATHS.root);
  return { kind: "none" };
}
