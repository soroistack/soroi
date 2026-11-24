import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { env } from "~/platform/env";

export function repoDir(id: number) {
  return join(resolve(env.PLAINGIT_DATA), "repos", `${id}.git`);
}

// A clean environment, so the server user's git config never reaches repos.
function baseEnv() {
  const out: Record<string, string> = {
    PATH: env.PATH,
    HOME: tmpdir(),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    LANG: "C.UTF-8",
  };
  const caFile = env.GIT_SSL_CAINFO || env.SSL_CERT_FILE;
  if (caFile) out.GIT_SSL_CAINFO = caFile;
  return out;
}

export type GitResult =
  | { ok: true; stdout: Buffer }
  | {
      ok: false;
      stderr: string;
      notFound: boolean;
      // The exit code, or null when git was killed (timeout).
      code: number | null;
      stdout: Buffer;
    };

const notFoundPatterns = [
  "Not a valid object name",
  "does not exist",
  "bad revision",
  "unknown revision",
  "not a tree object",
  "no such path",
  "Needed a single revision",
];

// Runs git in a bare repo. Reads time out after 10 seconds.
export function git(
  dir: string,
  args: string[],
  opts: {
    timeoutMs?: number;
    maxBytes?: number;
    env?: Record<string, string>;
    input?: string;
  } = {},
): Promise<GitResult> {
  return new Promise((done) => {
    const child = execFile(
      "git",
      ["-c", "core.quotepath=false", "-c", "safe.directory=*", ...args],
      {
        cwd: dir,
        env: { ...baseEnv(), ...opts.env, GIT_DIR: "." },
        encoding: "buffer",
        timeout: opts.timeoutMs ?? 10_000,
        maxBuffer: opts.maxBytes ?? 64 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (!error) {
          done({ ok: true, stdout });
          return;
        }
        const text = stderr.toString("utf8").trim() || error.message;
        done({
          ok: false,
          stderr: text,
          notFound: notFoundPatterns.some((p) => text.includes(p)),
          code: typeof error.code === "number" ? error.code : null,
          stdout,
        });
      },
    );
    child.stdin?.end(opts.input ?? "");
  });
}

// Like git(), but throws on failure. For reads that should not fail.
export async function gitText(dir: string, args: string[]) {
  const res = await git(dir, args);
  if (!res.ok) throw new Error(`git ${args[0] ?? ""} failed: ${res.stderr}`);
  return res.stdout.toString("utf8");
}

export async function initBare(dir: string) {
  await new Promise<void>((done, fail) => {
    execFile(
      "git",
      ["init", "--bare", "--quiet", "--initial-branch=main", dir],
      { env: baseEnv() },
      (error, _stdout, stderr) => {
        if (error)
          fail(
            new Error(`git init failed: ${String(stderr)}`, { cause: error }),
          );
        else done();
      },
    );
  });
}
