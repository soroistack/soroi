import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DokkrCopyDeps } from "~/features/offsite-backups/server/service";

const TIMEOUT_MS = 60 * 60 * 1000;

function run(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; input?: string } = {},
) {
  return new Promise<void>((resolve, reject) => {
    const child = execFile(
      command,
      args,
      { env: options.env, timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          reject(
            new Error(
              `${command} failed: ${String(stderr).trim().slice(-300) || error.message}`,
            ),
          );
        } else {
          resolve();
        }
      },
    );
    if (options.input !== undefined) child.stdin?.end(options.input);
  });
}

// libpq variables instead of a URL argument, so the password never shows in `ps`.
function libpqEnv(postgresUrl: string): NodeJS.ProcessEnv {
  const url = new URL(postgresUrl);
  return {
    PATH: "/usr/local/bin:/usr/bin:/bin",
    PGHOST: url.hostname || "localhost",
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get("sslmode") ?? "prefer",
  };
}

// Runs on the Dokkr server: pg_dump and gpg come from its Postgres and Ubuntu packages.
export function dokkrCopyDeps(postgresUrl: string): DokkrCopyDeps {
  return {
    makeEncryptedDump: async (passphrase) => {
      const dir = await mkdtemp(join(tmpdir(), "dokkr-copy-"));
      const plain = join(dir, "dokkr.dump");
      const sealed = `${plain}.gpg`;
      const cleanup = () => rm(dir, { recursive: true, force: true });
      try {
        await run(
          "pg_dump",
          ["--format=custom", "--no-owner", "--file", plain],
          { env: libpqEnv(postgresUrl) },
        );
        await run(
          "gpg",
          [
            "--batch",
            "--yes",
            "--quiet",
            "--pinentry-mode",
            "loopback",
            "--passphrase-fd",
            "0",
            "--symmetric",
            "--cipher-algo",
            "AES256",
            "--output",
            sealed,
            plain,
          ],
          { input: `${passphrase}\n` },
        );
        await rm(plain, { force: true });
        return { path: sealed, cleanup };
      } catch (error) {
        await cleanup();
        throw error;
      }
    },
    // Object-locked buckets require Content-MD5 on every upload.
    putFile: async (url, path) => {
      const body = await readFile(path);
      const md5 = createHash("md5").update(body).digest("base64");
      try {
        const response = await fetch(url, {
          method: "PUT",
          body,
          headers: { "Content-MD5": md5 },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        await response.body?.cancel();
        return { status: response.status, sizeBytes: body.length };
      } catch {
        return { status: null, sizeBytes: body.length };
      }
    },
  };
}
