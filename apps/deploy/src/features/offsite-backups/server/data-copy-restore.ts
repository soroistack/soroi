import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ChildProcess } from "node:child_process";
import type { OffsiteConfig } from "~/features/offsite-backups/server/service";
import { presignUrl } from "~/providers/object-storage/s3";

// Only folder copies, e.g. data/<appServerId>/errors/2031-03-10T0130.tar.gpg.
const DATA_COPY_KEY =
  /^data\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9-]{0,62}\/\d{4}-\d{2}-\d{2}T\d{4}\.tar\.gpg$/;
const DOWNLOAD_URL_TTL_SECONDS = 15 * 60;
const TIMEOUT_MS = 6 * 60 * 60 * 1000;

export type RestoreResult =
  | { ok: true; target: string; downloadedBytes: number }
  | {
      ok: false;
      reason: "bad_key" | "target_in_use" | "download" | "unpack";
      message: string;
    };

function stderrOf(child: ChildProcess) {
  let text = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    if (text.length < 64 * 1024) text += chunk.toString("utf8");
  });
  return () => text.trim().slice(-300);
}

function exitOf(child: ChildProcess) {
  return new Promise<number>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? -1));
  });
}

// gpg --decrypt | tar --extract. The plain archive streams between them and never touches disk.
async function decryptAndExtract(input: {
  sealed: string;
  target: string;
  passphrase: string;
}) {
  const gpg = spawn(
    "gpg",
    [
      "--batch",
      "--quiet",
      "--pinentry-mode",
      "loopback",
      "--passphrase-fd",
      "0",
      "--decrypt",
      input.sealed,
    ],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  // Owners and modes come back only when this runs as root. Otherwise the files are the runner's.
  const tar = spawn(
    "tar",
    [
      "--extract",
      "--file",
      "-",
      "--numeric-owner",
      "--same-permissions",
      "--directory",
      input.target,
    ],
    { stdio: [gpg.stdout, "ignore", "pipe"] },
  );
  // tar holds its own copy of the pipe. Dokkr's copy would keep gpg's close event from firing.
  gpg.stdout.destroy();
  const gpgError = stderrOf(gpg);
  const tarError = stderrOf(tar);
  gpg.stdin.end(`${input.passphrase}\n`);
  const timer = setTimeout(() => {
    gpg.kill("SIGKILL");
    tar.kill("SIGKILL");
  }, TIMEOUT_MS);
  try {
    const [gpgCode, tarCode] = await Promise.all([exitOf(gpg), exitOf(tar)]);
    if (gpgCode !== 0) {
      throw new Error(`gpg exited with ${gpgCode}: ${gpgError()}`);
    }
    if (tarCode !== 0) {
      throw new Error(`tar exited with ${tarCode}: ${tarError()}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function isFreshTarget(target: string) {
  try {
    const info = await stat(target);
    return info.isDirectory() && (await readdir(target)).length === 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return true;
    throw error;
  }
}

// Fetches one locked folder copy, decrypts it and unpacks it into a new, empty folder. It never
// writes into a live folder: the target must not exist or be empty. Putting the files back into
// the app is a separate, manual step (docs/mvp.md).
export async function restoreDataCopy(
  input: {
    config: OffsiteConfig;
    key: string;
    target: string;
    now?: Date;
  },
  deps: { fetch: typeof globalThis.fetch } = { fetch: globalThis.fetch },
): Promise<RestoreResult> {
  if (!DATA_COPY_KEY.test(input.key)) {
    return {
      ok: false,
      reason: "bad_key",
      message:
        "That is not the key of a folder copy. Keys look like data/<server>/<app>/<date>.tar.gpg.",
    };
  }
  if (!isAbsolute(input.target) || !(await isFreshTarget(input.target))) {
    return {
      ok: false,
      reason: "target_in_use",
      message:
        "The target must be an absolute path to a new or empty folder. A restore never writes into an existing folder.",
    };
  }
  await mkdir(input.target, { recursive: true, mode: 0o700 });
  const work = await mkdtemp(join(dirname(input.target), ".data-copy-"));
  const sealed = join(work, "copy.tar.gpg");
  let restored = false;
  try {
    const url = presignUrl(input.config.s3, {
      method: "GET",
      bucket: input.config.bucket,
      key: input.key,
      expiresSeconds: DOWNLOAD_URL_TTL_SECONDS,
      now: input.now,
    });
    const response = await deps
      .fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .catch(() => null);
    if (!response?.ok || !response.body) {
      await response?.body?.cancel();
      return {
        ok: false,
        reason: "download",
        message:
          response === null
            ? "The bucket could not be reached."
            : `The bucket answered ${response.status}.`,
      };
    }
    await pipeline(
      Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
      createWriteStream(sealed, { mode: 0o600 }),
    );
    const downloadedBytes = (await stat(sealed)).size;
    try {
      await decryptAndExtract({
        sealed,
        target: input.target,
        passphrase: input.config.passphrase,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        reason: "unpack",
        message: message.replaceAll(input.config.passphrase, "[redacted]"),
      };
    }
    restored = true;
    return { ok: true, target: input.target, downloadedBytes };
  } finally {
    await rm(work, { recursive: true, force: true });
    // A half-unpacked folder is worse than none.
    if (!restored) await rm(input.target, { recursive: true, force: true });
  }
}
