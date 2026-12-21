import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { APP_LABEL } from "~/features/apps/engine/host-runtime";

import type { HostContext, SqliteFile } from "./host-context";
import { redactText, runChecked } from "../run-process";
import { volumeMountpoint } from "./app-move";

type CopyCtx = Pick<
  HostContext,
  | "run"
  | "runPipe"
  | "files"
  | "makeTempDir"
  | "putFile"
  | "findSqliteFiles"
  | "now"
  | "log"
>;
type UploadCommand = Extract<HostCommand, { type: "uploadAppData" }>;
type CopyResult = Extract<
  HostCommandOutput,
  { kind: "appDataCopies" }
>["copies"][number];

const ARCHIVE_TIMEOUT_MS = 3 * 60 * 60 * 1000;
// The app is paused only while its SQLite files are copied on the local disk.
const SNAPSHOT_TIMEOUT_MS = 15 * 60 * 1000;
// Room the server keeps after the archive and the SQLite snapshots are written.
export const FREE_DISK_RESERVE_BYTES = 1024 ** 3;
// SQLite writes these next to a database. -shm is rebuilt on open, so it stays out of the copy.
const SQLITE_COMPANIONS = ["-wal", "-journal"];

function formatSize(bytes: number) {
  return bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

function firstNumber(text: string) {
  const match = /\d+/.exec(text.trim().split("\n").at(-1) ?? "");
  return match ? Number(match[0]) : null;
}

async function folderBytes(ctx: CopyCtx, mount: string) {
  const result = await runChecked(
    ctx.run,
    "du",
    ["--summarize", "--bytes", mount],
    { timeoutMs: ARCHIVE_TIMEOUT_MS },
  );
  const bytes = firstNumber(result.stdout.split("\t")[0] ?? "");
  if (bytes === null) throw new Error("du gave no folder size.");
  return bytes;
}

async function freeBytes(ctx: CopyCtx, dir: string) {
  const result = await runChecked(ctx.run, "df", [
    "--output=avail",
    "--block-size=1",
    dir,
  ]);
  const bytes = firstNumber(result.stdout);
  if (bytes === null) throw new Error("df gave no free space.");
  return bytes;
}

async function runningContainers(ctx: CopyCtx, slug: string) {
  const result = await runChecked(ctx.run, "docker", [
    "ps",
    "--filter",
    `label=${APP_LABEL}=${slug}`,
    "--filter",
    "status=running",
    "--format",
    "{{.Names}}",
  ]);
  return result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// Copies each SQLite database with its -wal and -journal files while the app's containers are
// paused (cgroup freezer). The copy equals the files after a crash at that moment, which SQLite
// recovers from on open. Requests wait during the pause; none fail. Returns the copied paths.
async function snapshotSqlite(
  ctx: CopyCtx,
  input: { slug: string; mount: string; staging: string; files: SqliteFile[] },
) {
  const containers = await runningContainers(ctx, input.slug);
  const started = ctx.now().getTime();
  if (containers.length > 0) {
    await runChecked(ctx.run, "docker", ["pause", ...containers]);
  }
  try {
    const copied: string[] = [];
    const mount = await ctx.files.realPath(input.mount);
    for (const file of input.files) {
      for (const suffix of ["", ...SQLITE_COMPANIONS]) {
        const path = `${file.path}${suffix}`;
        // A journal can appear after the scan. Only what exists while paused counts. A symlink
        // (or a path through one) is skipped: the app could point it at a host file.
        if (
          mount &&
          (await ctx.files.realPath(`${input.mount}/${path}`)) ===
            `${mount}/${path}`
        ) {
          copied.push(path);
        }
      }
    }
    await runChecked(
      ctx.run,
      "cp",
      [
        "--parents",
        "--no-dereference",
        "--preserve=all",
        "--sparse=always",
        "--",
        ...copied.map((path) => `${input.mount}/${path}`),
        input.staging,
      ],
      { timeoutMs: SNAPSHOT_TIMEOUT_MS },
    );
    return copied;
  } finally {
    if (containers.length > 0) {
      const resumed = await ctx.run("docker", ["unpause", ...containers]);
      if (resumed.code !== 0) {
        ctx.log(
          `Could not unpause ${containers.join(", ")}: ${resumed.stderr.trim().slice(0, 300)}`,
        );
      }
    }
    ctx.log(
      `Paused ${input.slug} for ${ctx.now().getTime() - started} ms to copy ${input.files.length} SQLite file(s).`,
    );
  }
}

async function copyOne(
  ctx: CopyCtx,
  command: UploadCommand,
  copy: UploadCommand["copies"][number],
): Promise<Omit<CopyResult, "appSlug">> {
  const mount = await volumeMountpoint(ctx, copy.appSlug);
  if (!mount) {
    return {
      status: "skipped",
      sizeBytes: 0,
      error: "The app has no persistent folder on the server yet.",
    };
  }
  const size = await folderBytes(ctx, mount);
  if (size > command.maxBytes) {
    return {
      status: "skipped",
      sizeBytes: size,
      error: `The folder is ${formatSize(size)}, over the ${formatSize(command.maxBytes)} limit of locked copies.`,
    };
  }
  const sqlite = await ctx.findSqliteFiles(mount);
  if (sqlite.some((file) => file.path.includes("\n"))) {
    throw new Error("A SQLite file name has a line break.");
  }
  const dir = await ctx.makeTempDir();
  try {
    const sqliteBytes = sqlite.reduce((sum, file) => sum + file.sizeBytes, 0);
    const needed = size + sqliteBytes + FREE_DISK_RESERVE_BYTES;
    const free = await freeBytes(ctx, dir);
    if (free < needed) {
      return {
        status: "skipped",
        sizeBytes: size,
        error: `The server has ${formatSize(free)} free disk. The copy needs ${formatSize(needed)}.`,
      };
    }
    const staging = `${dir}/snapshot`;
    const sealed = `${dir}/data.tar.gpg`;
    const tarArgs = ["--create", "--file", "-", "--numeric-owner", "--sparse"];
    let snapshotArgs: string[] = [];
    if (sqlite.length > 0) {
      await runChecked(ctx.run, "mkdir", ["--mode=700", staging]);
      const copied = await snapshotSqlite(ctx, {
        slug: copy.appSlug,
        mount,
        staging,
        files: sqlite,
      });
      // The live files of each database stay out. Member names differ ("./x.db" vs "x.db"), so
      // the anchored, literal exclusions never hit the snapshot copies listed after them.
      const excluded = sqlite.flatMap((file) =>
        ["", ...SQLITE_COMPANIONS, "-shm"].map(
          (suffix) => `./${file.path}${suffix}`,
        ),
      );
      await ctx.files.write(
        `${dir}/exclude`,
        `${excluded.join("\n")}\n`,
        0o600,
      );
      await ctx.files.write(
        `${dir}/snapshot-files`,
        `${copied.join("\n")}\n`,
        0o600,
      );
      tarArgs.push(
        "--anchored",
        "--no-wildcards",
        "--exclude-from",
        `${dir}/exclude`,
      );
      snapshotArgs = [
        "--directory",
        `${staging}${mount}`,
        "--verbatim-files-from",
        "--files-from",
        `${dir}/snapshot-files`,
      ];
    }
    const piped = await ctx.runPipe(
      {
        command: "tar",
        args: [...tarArgs, "--directory", mount, ".", ...snapshotArgs],
      },
      {
        command: "gpg",
        args: [
          "--batch",
          "--yes",
          "--quiet",
          "--pinentry-mode",
          "loopback",
          "--passphrase-fd",
          "3",
          "--symmetric",
          "--cipher-algo",
          "AES256",
          "--output",
          sealed,
        ],
        secretFd3: `${command.passphrase}\n`,
      },
      { timeoutMs: ARCHIVE_TIMEOUT_MS },
    );
    // tar exits with 1 when a file changed while it read it. Git and other live files are still
    // archived, so that counts as a copy.
    if (piped.producer.code !== 0 && piped.producer.code !== 1) {
      throw new Error(
        `tar exited with ${piped.producer.code}: ${piped.producer.stderr.trim().slice(-300)}`,
      );
    }
    if (piped.consumer.code !== 0) {
      throw new Error(
        `gpg exited with ${piped.consumer.code}: ${piped.consumer.stderr.trim().slice(-300)}`,
      );
    }
    const uploaded = await ctx.putFile(copy.url, sealed);
    if (
      uploaded.status === null ||
      uploaded.status < 200 ||
      uploaded.status >= 300
    ) {
      throw new Error(
        uploaded.status === null
          ? "The upload could not connect."
          : `The upload answered ${uploaded.status}.`,
      );
    }
    return { status: "uploaded", sizeBytes: uploaded.sizeBytes, error: null };
  } finally {
    await ctx.files.remove(dir);
  }
}

// Each app gets its own result, so one failure does not stop the others. Plain data stays in a
// private temp directory that is always deleted; only the gpg file leaves the server.
export async function uploadAppData(
  ctx: CopyCtx,
  command: UploadCommand,
): Promise<HostCommandOutput> {
  const secrets = [
    command.passphrase,
    ...command.copies.map((copy) => copy.url),
  ];
  const copies: CopyResult[] = [];
  for (const copy of command.copies) {
    try {
      copies.push({
        appSlug: copy.appSlug,
        ...(await copyOne(ctx, command, copy)),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      copies.push({
        appSlug: copy.appSlug,
        status: "failed",
        sizeBytes: 0,
        error: redactText(message, secrets).slice(0, 500),
      });
    }
  }
  return { kind: "appDataCopies", copies };
}

// An agent that stopped during a snapshot leaves the app paused. Runs at agent start.
export async function unpauseApps(ctx: Pick<HostContext, "run" | "log">) {
  const paused = await ctx.run("docker", [
    "ps",
    "--filter",
    `label=${APP_LABEL}`,
    "--filter",
    "status=paused",
    "--format",
    "{{.Names}}",
  ]);
  const names = paused.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (paused.code !== 0 || names.length === 0) return;
  await ctx.run("docker", ["unpause", ...names]);
  ctx.log(`Unpaused ${names.join(", ")} after a restart.`);
}
