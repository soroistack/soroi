import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { inject } from "vitest";
import { gitEnv } from "./git";

export type PgitResult = { code: number; stdout: string; stderr: string };

// pgitEnv gives pgit its own home, so it never reads or writes the real ~/.config/pgit.
export function pgitEnv(home: string): Record<string, string> {
  mkdirSync(join(home, ".config"), { recursive: true });
  mkdirSync(join(home, ".cache"), { recursive: true });
  return { ...gitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, ".config"), XDG_CACHE_HOME: join(home, ".cache"), NO_COLOR: "1" };
}

export function pgit(home: string, args: string[], opts: { cwd?: string; stdin?: string; timeout?: number } = {}): Promise<PgitResult> {
  return new Promise((resolve, reject) => {
    const proc = spawn(inject("pgitBin"), args, { cwd: opts.cwd ?? home, env: pgitEnv(home) });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (c) => (stdout += c));
    proc.stderr.on("data", (c) => (stderr += c));
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error(`pgit ${args.join(" ")} timed out\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, opts.timeout ?? 30_000);
    proc.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
    // A command that does not read stdin can exit first. The write then fails with EPIPE, which is not a test failure.
    proc.stdin.on("error", (e: NodeJS.ErrnoException) => {
      if (e.code !== "EPIPE") reject(e);
    });
    proc.stdin.end(opts.stdin ?? "");
  });
}

// startPgit runs a long-lived pgit command, like the runner, and collects its output.
export function startPgit(home: string, args: string[]) {
  const proc: ChildProcess = spawn(inject("pgitBin"), args, { cwd: home, env: pgitEnv(home) });
  const out = { text: "" };
  proc.stdout!.on("data", (c) => (out.text += c));
  proc.stderr!.on("data", (c) => (out.text += c));
  const exited = new Promise<number>((r) => proc.on("close", (code) => r(code ?? -1)));
  return {
    proc,
    out,
    exited,
    stop: async () => {
      if (proc.exitCode === null) {
        proc.kill("SIGTERM");
        const timer = setTimeout(() => proc.kill("SIGKILL"), 10_000);
        await exited;
        clearTimeout(timer);
      }
    },
  };
}
