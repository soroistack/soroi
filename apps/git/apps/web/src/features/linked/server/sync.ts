import type { Viewer } from "~/features/accounts/accounts";
import type { Failure, Repo } from "~/features/repos/server/service";
import { eq } from "drizzle-orm";
import { refsChanged } from "~/features/events/server/service";
import { providerName } from "~/features/integrations/integrations";
import { goneMessage, linkAccount } from "~/features/linked/server/accounts";
import { lockRepo } from "~/features/linked/server/lock";
import {
  diffRefs,
  fetchFrom,
  snapshotRefs,
} from "~/features/mirrors/server/service";
import { repos } from "~/features/repos/server/schema";
import { markPushed } from "~/features/repos/server/service";
import { db } from "~/platform/db";
import { git } from "~/platform/git";

// How old the copy may be when a git client reads or pushes. An older copy fetches first.
const freshForMs = 15_000;

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

// The heads of pull and merge requests come along, so a request from a fork still has its commits here.
const requestRefs = (provider: string) =>
  provider === "github"
    ? ["+refs/pull/*/head:refs/pull/*/head"]
    : ["+refs/merge-requests/*/head:refs/merge-requests/*/head"];

async function lastSync(repoId: number) {
  const [row] = await db
    .select({ at: repos.linkSyncedAt })
    .from(repos)
    .where(eq(repos.id, repoId))
    .limit(1);
  return row?.at ?? null;
}

async function record(repoId: number, error: string) {
  await db
    .update(repos)
    .set({ linkSyncedAt: new Date(), linkError: error })
    .where(eq(repos.id, repoId));
}

// Fetches from the original. With olderThanMs it skips a copy that is fresh enough. The changed refs run
// the steps of a push afterwards, outside the lock. actor is the PlainGit user whose action caused the
// fetch, like a merge; a plain fetch has none, so it starts no pipelines.
export async function syncLinked(
  repo: Repo,
  opts: { olderThanMs?: number; actor?: Viewer | null } = {},
) {
  if (!repo.linkProvider) return fail(400, "This repository is not linked");
  const release = await lockRepo(repo.id);
  let changes: ReturnType<typeof diffRefs> = [];
  try {
    if (opts.olderThanMs !== undefined) {
      const at = await lastSync(repo.id);
      if (at && Date.now() - at.getTime() < opts.olderThanMs)
        return { ok: true as const, changed: 0 };
    }
    const account = await linkAccount(repo);
    if (!account) {
      await record(repo.id, `${goneMessage(repo)}.`);
      return fail(400, goneMessage(repo));
    }
    const before = await snapshotRefs(repo.dir);
    const res = await fetchFrom(
      repo.dir,
      repo.linkUrl,
      account.token,
      requestRefs(repo.linkProvider),
    );
    if (!res.ok) {
      const message = `Fetch from ${providerName(account.provider)} failed. Check that ${account.login} can still read the repository`;
      console.warn("linked fetch failed", repo.id, res.code);
      await record(repo.id, `${message}.`);
      return fail(400, message);
    }
    await record(repo.id, "");
    changes = diffRefs(before, await snapshotRefs(repo.dir));
  } finally {
    release();
  }
  if (changes.length > 0) {
    await markPushed(repo.id);
    await refsChanged(repo, opts.actor ?? null, changes);
  }
  return { ok: true as const, changed: changes.length };
}

// Before git reads or pushes, a copy older than 15 seconds fetches first. A failed fetch is logged and
// git gets the copy it has.
export async function freshen(repo: Repo) {
  const res = await syncLinked(repo, { olderThanMs: freshForMs });
  if (!res.ok) console.warn("linked fresh read", repo.id, res.message);
}

// Fetches once when a commit is missing, like a pull request head pushed to the original a moment ago.
export async function ensureCommit(repo: Repo, sha: string) {
  const has = async () =>
    (
      await git(repo.dir, [
        "cat-file",
        "-e",
        "--end-of-options",
        `${sha}^{commit}`,
      ])
    ).ok;
  if (!sha || (await has())) return;
  await syncLinked(repo);
}

export async function linkStatus(repoId: number) {
  const [row] = await db
    .select({ syncedAt: repos.linkSyncedAt, error: repos.linkError })
    .from(repos)
    .where(eq(repos.id, repoId))
    .limit(1);
  return {
    syncedAt: row?.syncedAt ? Math.floor(row.syncedAt.getTime() / 1000) : null,
    error: row?.error ?? "",
  };
}
