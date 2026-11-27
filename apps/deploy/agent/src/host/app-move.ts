import type {
  HostCommand,
  HostCommandOutput,
  MoveFileKind,
} from "~/features/apps/host-protocol";
import {
  CONTAINER_PATHS,
  createOwnedDatabaseStatement,
  databaseSizeQuery,
  dropDatabaseStatement,
  HOST_PATHS,
  lockDatabaseStatement,
  POSTGRES_CONTAINER,
  POSTGRES_UID,
} from "~/features/app-databases/engine/shared-postgres";

import type { HostContext } from "./host-context";
import { redactText, runChecked } from "../run-process";
import { dataVolumeName } from "./containers";
import { decryptFile, encryptFile } from "./postgres/postgres-dumps";
import { containerPsql, containerPsqlValue } from "./postgres/postgres-exec";
import { hasOldDataVolume } from "./rename-migration";

type MoveCtx = Pick<
  HostContext,
  "run" | "files" | "makeTempDir" | "moveFiles" | "sleep" | "now" | "log"
>;
type Export = Extract<HostCommand, { type: "exportAppData" }>;
type Import = Extract<HostCommand, { type: "importAppData" }>;

const COPY_TIMEOUT_MS = 6 * 60 * 60 * 1000;

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function relayError(status: number | null, what: string) {
  return new Error(
    status === null
      ? `Dokkr could not be reached to ${what}.`
      : `Dokkr answered ${status} to ${what}.`,
  );
}

// Where Docker keeps the app's volume on this server. Null when the volume does not exist.
async function volumeMountpoint(ctx: MoveCtx, slug: string) {
  if (await hasOldDataVolume(ctx, slug)) {
    throw new Error(
      "The app's files are still in the volume from before the rename. Deploy the app once, then move it.",
    );
  }
  const result = await ctx.run("docker", [
    "volume",
    "inspect",
    "--format",
    "{{.Mountpoint}}",
    dataVolumeName(slug),
  ]);
  const path = result.stdout.trim();
  if (result.code !== 0 || path === "") return null;
  if (!path.startsWith("/var/lib/docker/")) {
    throw new Error("The app's volume is not where Docker keeps volumes.");
  }
  return path;
}

async function sealAndSend(
  ctx: MoveCtx,
  command: Export,
  input: { plain: string; kind: MoveFileKind },
) {
  const sealed = `${input.plain}.gpg`;
  try {
    await encryptFile(ctx, {
      plain: input.plain,
      sealed,
      passphrase: command.passphrase,
    });
    await ctx.files.remove(input.plain);
    const sent = await ctx.moveFiles.send({
      moveId: command.moveId,
      kind: input.kind,
      path: sealed,
      transferToken: command.transferToken,
    });
    if (sent.status === null || sent.status < 200 || sent.status >= 300) {
      throw relayError(sent.status, `take the ${input.kind} file`);
    }
    return sent.sizeBytes;
  } finally {
    await ctx.files.remove(input.plain);
    await ctx.files.remove(sealed);
  }
}

// The app is already stopped, so the dump and the folder are consistent. Plain copies stay in a
// private temp directory and are deleted; only the gpg files leave the server.
export async function exportAppData(
  ctx: MoveCtx,
  command: Export,
): Promise<HostCommandOutput> {
  const dir = await ctx.makeTempDir();
  const secrets = [command.passphrase, command.transferToken];
  try {
    let databaseBytes: number | null = null;
    let volumeBytes: number | null = null;
    if (command.database) {
      const inner = `/tmp/dokkr-move-${command.moveId}.dump`;
      const plain = `${dir}/database.dump`;
      try {
        await runChecked(
          ctx.run,
          "docker",
          [
            "exec",
            "--user",
            "postgres",
            POSTGRES_CONTAINER,
            "pg_dump",
            "--format=custom",
            "--no-owner",
            "--no-privileges",
            "--file",
            inner,
            "--dbname",
            command.database,
          ],
          { timeoutMs: COPY_TIMEOUT_MS },
        );
        await runChecked(ctx.run, "docker", [
          "cp",
          `${POSTGRES_CONTAINER}:${inner}`,
          plain,
        ]);
      } finally {
        await ctx.run("docker", [
          "exec",
          POSTGRES_CONTAINER,
          "rm",
          "-f",
          inner,
        ]);
      }
      databaseBytes = await sealAndSend(ctx, command, {
        plain,
        kind: "database",
      });
    }
    if (command.volume) {
      const mount = await volumeMountpoint(ctx, command.appSlug);
      const plain = `${dir}/volume.tar`;
      // A volume Docker never made, e.g. for an app that never ran, travels as an empty folder.
      await runChecked(
        ctx.run,
        "tar",
        mount
          ? [
              "--create",
              "--file",
              plain,
              "--numeric-owner",
              "--directory",
              mount,
              ".",
            ]
          : ["--create", "--file", plain, "--files-from", "/dev/null"],
        { timeoutMs: COPY_TIMEOUT_MS },
      );
      volumeBytes = await sealAndSend(ctx, command, { plain, kind: "volume" });
    }
    return { kind: "appData", databaseBytes, volumeBytes };
  } catch (error) {
    throw new Error(redactText(message(error), secrets).slice(0, 2_000));
  } finally {
    await ctx.files.remove(dir);
  }
}

async function fetchAndOpen(
  ctx: MoveCtx,
  command: Import,
  input: { kind: MoveFileKind; sealed: string; plain: string },
) {
  try {
    const fetched = await ctx.moveFiles.fetch({
      moveId: command.moveId,
      kind: input.kind,
      path: input.sealed,
      transferToken: command.transferToken,
    });
    if (
      fetched.status === null ||
      fetched.status < 200 ||
      fetched.status >= 300
    ) {
      throw relayError(fetched.status, `hand over the ${input.kind} file`);
    }
    await decryptFile(ctx, {
      sealed: input.sealed,
      plain: input.plain,
      passphrase: command.passphrase,
    });
    return fetched.sizeBytes;
  } finally {
    await ctx.files.remove(input.sealed);
  }
}

// Restores into the app's empty database and volume. Both start from empty, so a second
// attempt after a failure gives the same result.
export async function importAppData(
  ctx: MoveCtx,
  command: Import,
): Promise<HostCommandOutput> {
  const dir = await ctx.makeTempDir();
  const secrets = [command.passphrase, command.transferToken];
  try {
    let databaseBytes: number | null = null;
    let volumeBytes: number | null = null;
    if (command.database) {
      const { name, owner } = command.database;
      const file = `move-${command.moveId}.dump`;
      const plain = `${HOST_PATHS.transfer}/${file}`;
      try {
        databaseBytes = await fetchAndOpen(ctx, command, {
          kind: "database",
          sealed: `${dir}/database.dump.gpg`,
          plain,
        });
        await runChecked(ctx.run, "chown", [
          `${POSTGRES_UID}:${POSTGRES_UID}`,
          plain,
        ]);
        await containerPsql(ctx, dropDatabaseStatement(name));
        await containerPsql(ctx, createOwnedDatabaseStatement(name, owner));
        await containerPsql(ctx, lockDatabaseStatement(name));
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
            `--role=${owner}`,
            `--dbname=${name}`,
            `${CONTAINER_PATHS.transfer}/${file}`,
          ],
          { timeoutMs: COPY_TIMEOUT_MS },
        );
        const size = await containerPsqlValue(ctx, databaseSizeQuery(name));
        ctx.log(`Restored database ${name} (${size ?? "?"} bytes)`);
      } finally {
        await ctx.files.remove(plain);
      }
    }
    if (command.volume) {
      const plain = `${dir}/volume.tar`;
      volumeBytes = await fetchAndOpen(ctx, command, {
        kind: "volume",
        sealed: `${plain}.gpg`,
        plain,
      });
      await runChecked(ctx.run, "docker", [
        "volume",
        "create",
        dataVolumeName(command.appSlug),
      ]);
      const mount = await volumeMountpoint(ctx, command.appSlug);
      if (!mount) throw new Error("Docker did not make the app's volume.");
      await runChecked(ctx.run, "find", [mount, "-mindepth", "1", "-delete"]);
      await runChecked(
        ctx.run,
        "tar",
        [
          "--extract",
          "--file",
          plain,
          "--numeric-owner",
          "--same-permissions",
          "--directory",
          mount,
        ],
        { timeoutMs: COPY_TIMEOUT_MS },
      );
    }
    return { kind: "appData", databaseBytes, volumeBytes };
  } catch (error) {
    throw new Error(redactText(message(error), secrets).slice(0, 2_000));
  } finally {
    await ctx.files.remove(dir);
  }
}

// After the app moved away, or when a move to this server is undone. A missing volume is fine.
export async function removeAppData(
  ctx: Pick<HostContext, "run">,
  slug: string,
) {
  const result = await ctx.run("docker", [
    "volume",
    "rm",
    dataVolumeName(slug),
  ]);
  if (result.code !== 0 && !/no such volume/i.test(result.stderr)) {
    throw new Error(
      `The app's volume was not removed: ${result.stderr.trim().slice(0, 500)}`,
    );
  }
}
