import type { Commit } from "~/features/browse/browse";
import { isSha } from "~/features/browse/server/refs";
import { git } from "~/platform/git";

const logFormat = "--format=%H%x00%P%x00%an%x00%ae%x00%at%x00%s%x00%b%x1e";

export function parseCommits(out: string) {
  const commits: Commit[] = [];
  for (const raw of out.split("\x1e")) {
    const fields = raw.replace(/^\n+/, "").split("\0");
    if (fields.length < 7) continue;
    const [
      sha = "",
      parents = "",
      authorName = "",
      authorEmail = "",
      date = "0",
      subject = "",
    ] = fields;
    commits.push({
      sha,
      parents: parents.split(" ").filter(Boolean),
      authorName,
      authorEmail,
      authorDate: Number(date),
      subject,
      body: fields.slice(6).join("\0").trim(),
    });
  }
  return commits;
}

// One page of history. It asks for one extra commit to know if a next page exists.
export async function log(
  dir: string,
  commit: string,
  path: string,
  skip: number,
  limit: number,
) {
  const args = [
    "log",
    logFormat,
    `--skip=${skip}`,
    "-n",
    String(limit + 1),
    commit,
    "--",
  ];
  if (path) args.push(path);
  const res = await git(dir, args);
  if (!res.ok) return { commits: [], hasMore: false };
  const commits = parseCommits(res.stdout.toString("utf8")).map((c) => ({
    ...c,
    body: undefined,
  }));
  return { commits: commits.slice(0, limit), hasMore: commits.length > limit };
}

export async function lastCommit(dir: string, commit: string, path: string) {
  const { commits } = await log(dir, commit, path, 0, 1);
  return commits[0] ?? null;
}

export async function commitBySha(dir: string, sha: string) {
  if (!isSha(sha)) return null;
  const res = await git(dir, [
    "log",
    logFormat,
    "-n",
    "1",
    "--end-of-options",
    `${sha}^{commit}`,
  ]);
  if (!res.ok) return null;
  return parseCommits(res.stdout.toString("utf8"))[0] ?? null;
}

export async function commitCount(dir: string, commit: string) {
  const res = await git(dir, ["rev-list", "--count", commit]);
  return res.ok ? Number(res.stdout.toString("utf8").trim()) : 0;
}

// The commits in head that base does not have, oldest first, like a merge request's commits.
export async function rangeLog(
  dir: string,
  base: string,
  head: string,
  limit: number,
) {
  const res = await git(dir, [
    "log",
    logFormat,
    "--reverse",
    "-n",
    String(limit),
    "--end-of-options",
    head,
    `^${base}`,
  ]);
  if (!res.ok) return [];
  return parseCommits(res.stdout.toString("utf8")).map((c) => ({
    ...c,
    body: undefined,
  }));
}

export async function rangeCount(dir: string, base: string, head: string) {
  if (!base || !head) return 0;
  const res = await git(dir, [
    "rev-list",
    "--count",
    "--end-of-options",
    head,
    `^${base}`,
  ]);
  return res.ok ? Number(res.stdout.toString("utf8").trim()) : 0;
}

export async function rangeFileCount(dir: string, base: string, head: string) {
  if (!base || !head) return 0;
  const res = await git(dir, [
    "diff",
    "--name-only",
    "-z",
    "--end-of-options",
    base,
    head,
  ]);
  return res.ok ? res.stdout.toString("utf8").split("\0").length - 1 : 0;
}
