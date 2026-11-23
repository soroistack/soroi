import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Server, User } from "./server";

export type GitResult = { code: number; output: string; stdout: string };

type GitOptions = { sshKey?: string; env?: Record<string, string> };

// gitEnv keeps the user's git config and credential helpers out of the tests.
export function gitEnv(opts: GitOptions = {}): Record<string, string> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "/tmp",
    LANG: "C.UTF-8",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.test",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.test",
    ...opts.env,
  };
  if (opts.sshKey) {
    env.GIT_SSH_COMMAND = `ssh -i ${opts.sshKey} -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR`;
  }
  return env;
}

export function tryGit(cwd: string, args: string[], opts: GitOptions = {}): Promise<GitResult> {
  return new Promise((resolve) => {
    execFile("git", args, { cwd, env: gitEnv(opts), maxBuffer: 64 << 20 }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as any).code === "number" ? (err as any).code : 1) : 0;
      resolve({ code, stdout: stdout.trim(), output: (stdout + stderr).trim() });
    });
  });
}

// git runs git and returns stdout. It fails the test with git's output when git fails.
export async function git(cwd: string, ...args: string[]): Promise<string> {
  const res = await tryGit(cwd, args);
  if (res.code !== 0) throw new Error(`git ${args.join(" ")} failed (${res.code}):\n${res.output}`);
  return res.stdout;
}

export async function gitWith(opts: GitOptions, cwd: string, ...args: string[]): Promise<string> {
  const res = await tryGit(cwd, args, opts);
  if (res.code !== 0) throw new Error(`git ${args.join(" ")} failed (${res.code}):\n${res.output}`);
  return res.stdout;
}

let dirCounter = 0;

// workDir makes a new empty folder in the server's scratch folder.
export function workDir(server: Server, name = "w"): string {
  dirCounter++;
  const dir = join(server.work, `${name}-${dirCounter}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeFile(dir: string, path: string, content: string) {
  const full = join(dir, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

// commit writes the files and commits them. It returns the new commit SHA.
export async function commit(dir: string, files: Record<string, string>, message: string): Promise<string> {
  for (const [path, content] of Object.entries(files)) writeFile(dir, path, content);
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", message);
  return git(dir, "rev-parse", "HEAD");
}

// localRepo makes a work tree with one commit on the branch.
export async function localRepo(server: Server, files: Record<string, string> = { "README.md": "# hello\n" }, branch = "main") {
  const dir = workDir(server, "repo");
  await git(dir, "init", "-q", "-b", branch);
  const sha = await commit(dir, files, "first");
  return { dir, sha };
}

// authUrl is the HTTP clone URL of a repo with credentials in it.
export function authUrl(server: Server, user: string, secret: string, fullName: string): string {
  return `http://${encodeURIComponent(user)}:${encodeURIComponent(secret)}@127.0.0.1:${server.httpPort}/${fullName}.git`;
}

export function remoteOf(server: Server, user: User, fullName: string): string {
  return authUrl(server, user.username, user.token, fullName);
}

// createRepo makes a repo through API v1 and returns its JSON.
export async function createRepo(user: User, name: string, opts: { namespace?: string; isPrivate?: boolean; description?: string } = {}) {
  const res = await user.api.post("/api/v1/repos", { name, isPrivate: opts.isPrivate ?? true, namespace: opts.namespace, description: opts.description ?? "" });
  if (res.status !== 200) throw new Error(`create repo ${name}: ${res.status} ${res.text}`);
  return res.json as { fullName: string; cloneHttp: string; cloneSsh: string; defaultBranch: string; webUrl: string };
}

// pushedRepo creates a repo, and pushes a first commit with the files to main.
export async function pushedRepo(server: Server, user: User, name: string, files: Record<string, string> = { "README.md": "# hello\n" }, opts: { namespace?: string; isPrivate?: boolean } = {}) {
  const repo = await createRepo(user, name, opts);
  const { dir, sha } = await localRepo(server, files);
  const remote = remoteOf(server, user, repo.fullName);
  await git(dir, "push", "-q", remote, "main");
  return { repo, dir, sha, remote };
}
