import type { Viewer } from "~/features/accounts/accounts";
import type { RefChange } from "~/features/merge-requests/server/service";
import type { Role } from "~/features/repos/repos";
import type { Failure, Repo } from "~/features/repos/server/service";
import type { GitResult } from "~/platform/git";
import { eq, ne } from "drizzle-orm";
import { refsChanged } from "~/features/events/server/service";
import { integrationToken } from "~/features/integrations/server/service";
import { ZERO_SHA } from "~/features/merge-requests/server/service";
import {
  cleanRemoteUrl,
  nameFromUrl,
  openRemote,
} from "~/features/mirrors/server/remote";
import { roleAtLeast } from "~/features/repos/repos";
import { repos } from "~/features/repos/server/schema";
import {
  createRepo,
  deleteRepo,
  markPushed,
  repoById,
} from "~/features/repos/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { git } from "~/platform/git";

const fetchTimeoutMs = 15 * 60_000;

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

async function gitRemote(
  dir: string,
  remote: string,
  token: string,
  args: (url: string) => string[],
  timeoutMs: number,
): Promise<GitResult> {
  let opened: Awaited<ReturnType<typeof openRemote>>;
  try {
    opened = await openRemote(remote, token);
  } catch (error) {
    return {
      ok: false,
      stderr: String(error),
      notFound: false,
      code: null,
      stdout: Buffer.alloc(0),
    };
  }
  return git(dir, args(opened.url), { timeoutMs, env: opened.env });
}

// Copies every branch and tag and drops the ones the remote no longer has. extra adds refspecs.
export function fetchFrom(
  dir: string,
  remote: string,
  token: string,
  extra: string[] = [],
) {
  return gitRemote(
    dir,
    remote,
    token,
    (url) => [
      "fetch",
      "--prune",
      "--no-tags",
      "--quiet",
      "--end-of-options",
      url,
      "+refs/heads/*:refs/heads/*",
      "+refs/tags/*:refs/tags/*",
      ...extra,
    ],
    fetchTimeoutMs,
  );
}

async function branchNames(dir: string) {
  const res = await git(dir, [
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads/",
  ]);
  return res.ok ? res.stdout.toString("utf8").split("\n").filter(Boolean) : [];
}

// Makes the default branch match the remote's. Without an answer it keeps main, or takes the
// first branch, like gitd does after a first push.
export async function setHeadFromRemote(
  dir: string,
  remote: string,
  token: string,
) {
  const res = await gitRemote(
    dir,
    remote,
    token,
    (url) => ["ls-remote", "--symref", "--end-of-options", url, "HEAD"],
    60_000,
  );
  const line = res.ok
    ? res.stdout
        .toString("utf8")
        .split("\n")
        .find((l) => l.startsWith("ref: refs/heads/"))
    : undefined;
  const branches = await branchNames(dir);
  const remoteHead = line?.slice("ref: refs/heads/".length).split("\t")[0];
  const head =
    remoteHead && branches.includes(remoteHead)
      ? remoteHead
      : branches.includes("main")
        ? "main"
        : branches[0];
  if (head) await git(dir, ["symbolic-ref", "HEAD", `refs/heads/${head}`]);
}

export async function snapshotRefs(dir: string) {
  const res = await git(dir, [
    "for-each-ref",
    "--format=%(objectname) %(refname)",
    "refs/heads/",
    "refs/tags/",
  ]);
  const refs = new Map<string, string>();
  if (!res.ok) return refs;
  for (const line of res.stdout.toString("utf8").split("\n")) {
    const at = line.indexOf(" ");
    if (at > 0) refs.set(line.slice(at + 1), line.slice(0, at));
  }
  return refs;
}

export function diffRefs(
  before: Map<string, string>,
  after: Map<string, string>,
) {
  const changes: RefChange[] = [];
  for (const [ref, sha] of after)
    if (before.get(ref) !== sha)
      changes.push({ ref, before: before.get(ref) ?? ZERO_SHA, after: sha });
  for (const [ref, sha] of before)
    if (!after.has(ref)) changes.push({ ref, before: sha, after: ZERO_SHA });
  return changes;
}

export interface ImportInput {
  url?: string;
  token?: string;
  mirror?: boolean;
  name?: string;
  namespace?: string;
  description?: string;
  isPrivate?: boolean;
  // Uses the token of a connected GitHub or GitLab account instead of token.
  integrationId?: number;
}

// Creates a repo and copies every branch and tag from the remote. A mirror keeps fetching from the
// remote and refuses pushes. A failed fetch removes the new repo again.
export async function importRepo(viewer: Viewer, input: ImportInput) {
  let token = (input.token ?? "").trim();
  if (input.integrationId) {
    const res = await integrationToken(
      viewer,
      input.integrationId,
      input.url ?? "",
    );
    if (!res.ok) return res;
    token = res.token;
  }
  const remote = cleanRemoteUrl(input.url ?? "");
  if (!remote)
    return fail(
      400,
      "Enter an https URL, like https://github.com/owner/repo.git",
    );
  const created = await createRepo(viewer, {
    namespace: input.namespace,
    name: (input.name ?? "").trim() || nameFromUrl(remote),
    description: input.description,
    isPrivate: input.isPrivate,
  });
  if (!created.ok) return created;
  const repo = created.repo;
  const fetched = await fetchFrom(repo.dir, remote, token);
  if (!fetched.ok) {
    console.warn("import failed", remote, fetched.stderr);
    await deleteRepo(repo, "admin");
    return fail(
      400,
      "Could not fetch from that URL. Check the URL, and add a token for a private repo",
    );
  }
  await setHeadFromRemote(repo.dir, remote, token);
  const now = new Date();
  await db
    .update(repos)
    .set({
      pushedAt: now,
      ...(input.mirror
        ? { mirrorUrl: remote, mirrorToken: token, mirrorSyncedAt: now }
        : {}),
    })
    .where(eq(repos.id, repo.id));
  const fresh = await repoById(repo.id);
  if (!fresh) throw new Error("The imported repo is missing.");
  return { ok: true as const, repo: fresh };
}

// Fetches a mirror once. The changed refs go through the same steps as a push, without a pusher,
// so webhooks fire and merge requests update but no pipeline starts.
export async function syncMirror(repo: Repo) {
  const [row] = await db
    .select({ url: repos.mirrorUrl, token: repos.mirrorToken })
    .from(repos)
    .where(eq(repos.id, repo.id))
    .limit(1);
  if (!row?.url) return fail(400, "This repository is not a mirror");
  const before = await snapshotRefs(repo.dir);
  const res = await fetchFrom(repo.dir, row.url, row.token);
  const now = new Date();
  if (!res.ok) {
    console.warn("mirror sync failed", repo.id, res.stderr);
    await db
      .update(repos)
      .set({
        mirrorSyncedAt: now,
        mirrorError: "Fetch failed. Check the URL and token.",
      })
      .where(eq(repos.id, repo.id));
    return fail(400, "Fetch failed. Check the URL and token");
  }
  await db
    .update(repos)
    .set({ mirrorSyncedAt: now, mirrorError: "" })
    .where(eq(repos.id, repo.id));
  const changes = diffRefs(before, await snapshotRefs(repo.dir));
  if (changes.length > 0) {
    await markPushed(repo.id);
    await refsChanged(repo, null, changes);
  }
  return { ok: true as const, changed: changes.length };
}

export async function mirrorStatus(repoId: number) {
  const [row] = await db
    .select({
      url: repos.mirrorUrl,
      syncedAt: repos.mirrorSyncedAt,
      error: repos.mirrorError,
    })
    .from(repos)
    .where(eq(repos.id, repoId))
    .limit(1);
  return row?.url
    ? {
        url: row.url,
        syncedAt: row.syncedAt
          ? Math.floor(row.syncedAt.getTime() / 1000)
          : null,
        error: row.error,
      }
    : null;
}

// Turns a mirror into a normal repo that takes pushes. The token is deleted.
export async function stopMirroring(repo: Repo, role: Role) {
  if (!roleAtLeast(role, "admin")) return fail(403, "You do not have access");
  await db
    .update(repos)
    .set({ mirrorUrl: "", mirrorToken: "", mirrorError: "" })
    .where(eq(repos.id, repo.id));
  return { ok: true as const };
}

let syncing = false;

// Fetches every mirror one at a time, so memory stays low. A slow round skips the next tick.
async function syncAll() {
  if (syncing) return;
  syncing = true;
  try {
    const list = await db
      .select({ id: repos.id })
      .from(repos)
      .where(ne(repos.mirrorUrl, ""));
    for (const { id } of list) {
      const repo = await repoById(id);
      if (repo) await syncMirror(repo);
    }
  } finally {
    syncing = false;
  }
}

export function startMirroring() {
  const timer = setInterval(() => {
    syncAll().catch((error: unknown) => console.error("sync mirrors", error));
  }, env.PLAINGIT_MIRROR_INTERVAL * 1000);
  timer.unref();
}
