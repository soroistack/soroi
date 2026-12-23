import type { Viewer } from "~/features/accounts/accounts";
import type {
  MergeState,
  MrAction,
  MrState,
} from "~/features/merge-requests/merge-requests";
import type { Role } from "~/features/repos/repos";
import type { Failure, Repo } from "~/features/repos/server/service";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { workspaceEmail } from "~/features/accounts/server/soroi";
import { rangeLog } from "~/features/browse/server/log";
import { renderComment } from "~/features/browse/server/markdown";
import { branchSha, mergeBase } from "~/features/browse/server/refs";
import { titleMessage } from "~/features/merge-requests/merge-requests";
import {
  mergeRequests,
  mrApprovals,
  mrComments,
} from "~/features/merge-requests/server/schema";
import { roleAtLeast } from "~/features/repos/repos";
import { repos } from "~/features/repos/server/schema";
import { db, first, run, withTransaction } from "~/platform/db";
import { suiteMode } from "~/platform/env";
import { git } from "~/platform/git";

export const ZERO_SHA = "0000000000000000000000000000000000000000";

export interface RefChange {
  ref: string;
  before: string;
  after: string;
}

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

type Row = typeof mergeRequests.$inferSelect;

async function usernames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (wanted.length === 0) return names;
  const rows = await db
    .select({ id: user.id, username: user.username })
    .from(user)
    .where(inArray(user.id, wanted));
  for (const r of rows) names.set(r.id, r.username ?? "");
  return names;
}

// The public shape of a merge request, for the UI, API v1 and webhooks. Dates are unix seconds.
function present(row: Row, names: Map<string, string>) {
  return {
    id: row.id,
    repoId: row.repoId,
    authorId: row.authorId,
    number: row.number,
    title: row.title,
    description: row.description,
    sourceBranch: row.sourceBranch,
    targetBranch: row.targetBranch,
    state: row.state,
    author: row.authorId ? (names.get(row.authorId) ?? "") : "",
    headSha: row.headSha,
    baseSha: row.baseSha,
    mergeSha: row.mergeSha,
    mergedBy: row.mergedBy ? (names.get(row.mergedBy) ?? "") : "",
    createdAt: seconds(row.createdAt),
    updatedAt: seconds(row.updatedAt),
    closedAt: row.closedAt ? seconds(row.closedAt) : null,
  };
}

export type MergeRequest = ReturnType<typeof present>;

async function presentAll(rows: Row[]) {
  const names = await usernames(rows.flatMap((r) => [r.authorId, r.mergedBy]));
  return rows.map((r) => present(r, names));
}

export async function getMr(repoId: number, number: number) {
  if (!Number.isSafeInteger(number)) return null;
  const rows = await db
    .select()
    .from(mergeRequests)
    .where(
      and(eq(mergeRequests.repoId, repoId), eq(mergeRequests.number, number)),
    )
    .limit(1);
  const [mr] = await presentAll(rows);
  return mr ?? null;
}

// The repo's merge requests in one state, newest first. No state means all.
export async function listMrs(repoId: number, state?: MrState) {
  const rows = await db
    .select()
    .from(mergeRequests)
    .where(
      state
        ? and(eq(mergeRequests.repoId, repoId), eq(mergeRequests.state, state))
        : eq(mergeRequests.repoId, repoId),
    )
    .orderBy(desc(mergeRequests.number))
    .limit(200);
  return presentAll(rows);
}

export async function countByState(repoId: number) {
  const rows = await db
    .select({ state: mergeRequests.state, n: count() })
    .from(mergeRequests)
    .where(eq(mergeRequests.repoId, repoId))
    .groupBy(mergeRequests.state);
  const out: Record<MrState, number> = { open: 0, merged: 0, closed: 0 };
  for (const r of rows) out[r.state] = r.n;
  return out;
}

export async function countOpen(repoId: number) {
  const [row] = await db
    .select({ n: count() })
    .from(mergeRequests)
    .where(
      and(eq(mergeRequests.repoId, repoId), eq(mergeRequests.state, "open")),
    );
  return row?.n ?? 0;
}

export async function openMrNumber(
  repoId: number,
  source: string,
  target: string,
) {
  const [row] = await db
    .select({ number: mergeRequests.number })
    .from(mergeRequests)
    .where(
      and(
        eq(mergeRequests.repoId, repoId),
        eq(mergeRequests.sourceBranch, source),
        eq(mergeRequests.targetBranch, target),
        eq(mergeRequests.state, "open"),
      ),
    )
    .limit(1);
  return row?.number ?? null;
}

export interface CreateInput {
  title?: string;
  description?: string;
  sourceBranch?: string;
  targetBranch?: string;
}

export async function createMr(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  input: CreateInput,
) {
  if (!viewer) return fail(401, "Log in to continue");
  if (!roleAtLeast(role, "write")) return fail(403, "You do not have access");
  const title = (input.title ?? "").trim();
  if (title === "" || title.length > 255) return fail(400, titleMessage);
  const source = input.sourceBranch ?? "";
  const target = input.targetBranch ?? "";
  if (source === target) return fail(400, "Pick two different branches");
  const [head, targetSha] = await Promise.all([
    source ? branchSha(repo.dir, source) : "",
    target ? branchSha(repo.dir, target) : "",
  ]);
  if (!head || !targetSha) return fail(400, "Both branches must exist");
  const base = await mergeBase(repo.dir, targetSha, head);
  if (base === head)
    return fail(400, `${source} has no commits that ${target} does not have`);
  const existing = await openMrNumber(repo.id, source, target);
  if (existing !== null)
    return fail(
      409,
      `Merge request !${existing} already merges these branches`,
    );

  const now = new Date();
  const number = await withTransaction(function* (tx) {
    // The update hands out the number, so two merge requests never get the same one.
    const counter = yield* first(
      tx
        .update(repos)
        .set({ nextMrNumber: sql`${repos.nextMrNumber} + 1` })
        .where(eq(repos.id, repo.id))
        .returning({ next: repos.nextMrNumber }),
    );
    if (!counter) throw new Error("The repo is missing.");
    yield* run(
      tx.insert(mergeRequests).values({
        repoId: repo.id,
        number: counter.next - 1,
        authorId: viewer.id,
        title,
        description: (input.description ?? "").trim(),
        sourceBranch: source,
        targetBranch: target,
        headSha: head,
        baseSha: base,
        createdAt: now,
        updatedAt: now,
      }),
    );
    return counter.next - 1;
  });
  const mr = await getMr(repo.id, number);
  if (!mr) throw new Error("The new merge request is missing.");
  return { ok: true as const, mr };
}

export interface UpdateInput {
  title?: string;
  description?: string;
  state?: string;
}

// Edits the title or description, or closes and reopens. The author may do this without write access.
// The action is the webhook action, or null when the state did not change.
export async function updateMr(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  mr: MergeRequest,
  input: UpdateInput,
) {
  if (!viewer) return fail(401, "Log in to continue");
  const isAuthor = mr.authorId === viewer.id;
  if (!roleAtLeast(role, "write") && !isAuthor)
    return fail(403, "You do not have access");
  if (mr.state === "merged" && input.state !== undefined)
    return fail(400, "A merged merge request cannot change state");
  const now = new Date();
  // Every check runs first, so one update writes the whole change or nothing.
  const changes: Partial<Row> = {};
  if (input.title !== undefined) {
    const title = input.title.trim();
    if (title === "" || title.length > 255) return fail(400, titleMessage);
    changes.title = title;
  }
  if (input.description !== undefined)
    changes.description = input.description.trim();
  let action: "closed" | "reopened" | null = null;
  if (input.state !== undefined && input.state !== mr.state) {
    if (input.state === "closed") {
      Object.assign(changes, { state: "closed", closedAt: now });
      action = "closed";
    } else if (input.state === "open") {
      const head = await branchSha(repo.dir, mr.sourceBranch);
      if (!head)
        return fail(400, "The source branch is gone. Push it again to reopen");
      if (
        (await openMrNumber(repo.id, mr.sourceBranch, mr.targetBranch)) !== null
      )
        return fail(
          409,
          "Another open merge request already merges these branches",
        );
      Object.assign(changes, { state: "open", closedAt: null, headSha: head });
      action = "reopened";
    } else return fail(400, "State must be open or closed");
  }
  if (Object.keys(changes).length > 0)
    await db
      .update(mergeRequests)
      .set({ ...changes, updatedAt: now })
      .where(eq(mergeRequests.id, mr.id));
  return { ok: true as const, action };
}

export interface Mergeability {
  state: MergeState;
  conflicts: string[];
  targetSha: string;
  headSha: string;
  tree: string;
}

// Merges the two branches in memory. Nothing is written to any branch.
export async function checkMerge(
  dir: string,
  mr: Pick<MergeRequest, "sourceBranch" | "targetBranch">,
): Promise<Mergeability> {
  const none = { conflicts: [], targetSha: "", headSha: "", tree: "" };
  const head = await branchSha(dir, mr.sourceBranch);
  if (!head) return { state: "noSource", ...none };
  const target = await branchSha(dir, mr.targetBranch);
  if (!target) return { state: "noTarget", ...none };
  const shas = { ...none, headSha: head, targetSha: target };
  if ((await mergeBase(dir, target, head)) === head)
    return { state: "merged", ...shas };
  const res = await git(
    dir,
    [
      "merge-tree",
      "--write-tree",
      "--name-only",
      "--no-messages",
      "--end-of-options",
      target,
      head,
    ],
    { timeoutMs: 30_000 },
  );
  const lines = res.stdout.toString("utf8").trim().split("\n");
  if (!res.ok) {
    const conflicts = res.code === 1 ? lines.slice(1).filter(Boolean) : [];
    return { state: "conflict", ...shas, conflicts };
  }
  const tree = lines[0] ?? "";
  if (!tree) return { state: "conflict", ...shas };
  return { state: "ok", ...shas, tree };
}

async function commitEmail(repo: Repo, userId: string, email: string) {
  const picked = suiteMode
    ? await workspaceEmail(repo.namespaceId, userId)
    : null;
  return picked ?? email;
}

async function identity(repo: Repo, userId: string) {
  const [row] = await db
    .select({ username: user.username, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row
    ? {
        name: row.username ?? "",
        email: await commitEmail(repo, userId, row.email),
      }
    : null;
}

export interface MergeInput {
  deleteSource?: boolean;
  squash?: boolean;
}

// Makes a merge commit on the target branch, or one squashed commit. It returns the changed refs,
// so the caller can update other merge requests and send push webhooks.
export async function mergeMr(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  mr: MergeRequest,
  input: MergeInput,
) {
  if (!viewer) return fail(401, "Log in to continue");
  if (!roleAtLeast(role, "write")) return fail(403, "You do not have access");
  if (repo.mirrorUrl)
    return fail(400, "A mirror cannot merge. Merge in the source repository");
  if (mr.state !== "open")
    return fail(400, "Only an open merge request can be merged");
  const check = await checkMerge(repo.dir, mr);
  if (check.state === "conflict")
    return fail(
      409,
      "The branches have conflicts. Merge the target into the source branch locally, then push",
    );
  if (check.state === "noSource" || check.state === "noTarget")
    return fail(400, "A branch of this merge request is gone");
  if (check.state === "merged")
    return fail(400, "The target branch already has these commits");

  const merger = {
    name: viewer.username,
    email: await commitEmail(repo, viewer.id, viewer.email),
  };
  let author = merger;
  let message = `Merge branch '${mr.sourceBranch}' into '${mr.targetBranch}'\n\n${mr.title}\n\nMerge request !${mr.number}\n`;
  let parents = ["-p", check.targetSha, "-p", check.headSha];
  const base = await mergeBase(repo.dir, check.targetSha, check.headSha);
  if (input.squash) {
    // The merge request author stays the commit author, and the person who merges is the committer.
    const subjects = await rangeLog(repo.dir, base, check.headSha, 10_000);
    message = `${mr.title} (!${mr.number})\n`;
    if (subjects.length > 0)
      message += `\n${subjects.map((c) => `* ${c.subject}`).join("\n")}\n`;
    parents = ["-p", check.targetSha];
    const original = mr.authorId ? await identity(repo, mr.authorId) : null;
    if (original) author = original;
  }
  const commit = await git(repo.dir, ["commit-tree", check.tree, ...parents], {
    timeoutMs: 30_000,
    input: message,
    env: {
      GIT_AUTHOR_NAME: author.name,
      GIT_AUTHOR_EMAIL: author.email,
      GIT_COMMITTER_NAME: merger.name,
      GIT_COMMITTER_EMAIL: merger.email,
    },
  });
  if (!commit.ok) throw new Error(`git commit-tree failed: ${commit.stderr}`);
  const mergeSha = commit.stdout.toString("utf8").trim();
  // The old value makes this a compare-and-swap. A push that lands in between makes it fail instead of losing commits.
  const moved = await git(repo.dir, [
    "update-ref",
    "-m",
    "merge request",
    `refs/heads/${mr.targetBranch}`,
    mergeSha,
    check.targetSha,
  ]);
  if (!moved.ok)
    return fail(409, "The target branch moved while merging. Try again");
  const changes: RefChange[] = [
    {
      ref: `refs/heads/${mr.targetBranch}`,
      before: check.targetSha,
      after: mergeSha,
    },
  ];
  if (input.deleteSource) {
    const removed = await git(repo.dir, [
      "update-ref",
      "-d",
      `refs/heads/${mr.sourceBranch}`,
      check.headSha,
    ]);
    if (removed.ok)
      changes.push({
        ref: `refs/heads/${mr.sourceBranch}`,
        before: check.headSha,
        after: ZERO_SHA,
      });
  }
  const now = new Date();
  await withTransaction(function* (tx) {
    yield* run(
      tx
        .update(mergeRequests)
        .set({
          state: "merged",
          mergeSha,
          mergedBy: viewer.id,
          headSha: check.headSha,
          baseSha: base,
          closedAt: now,
          updatedAt: now,
        })
        .where(eq(mergeRequests.id, mr.id)),
    );
    yield* run(
      tx.update(repos).set({ pushedAt: now }).where(eq(repos.id, repo.id)),
    );
  });
  return { ok: true as const, changes };
}

// The commits to compare. An open merge request follows its branches; a closed or merged one keeps
// the stored range.
export async function mrRange(dir: string, mr: MergeRequest) {
  if (mr.state === "open") {
    const [head, target] = await Promise.all([
      branchSha(dir, mr.sourceBranch),
      branchSha(dir, mr.targetBranch),
    ]);
    if (head && target)
      return { base: await mergeBase(dir, target, head), head };
  }
  return { base: mr.baseSha, head: mr.headSha };
}

export async function listComments(mrId: number) {
  const rows = await db
    .select()
    .from(mrComments)
    .where(eq(mrComments.mrId, mrId))
    .orderBy(asc(mrComments.id));
  const names = await usernames(rows.map((r) => r.authorId));
  return rows.map((r) => ({
    id: r.id,
    author: r.authorId ? (names.get(r.authorId) ?? "") : "",
    body: r.body,
    path: r.path,
    side: r.side,
    line: r.line,
    commitSha: r.commitSha,
    createdAt: seconds(r.createdAt),
    html: renderComment(r.body),
  }));
}

export type MrComment = Awaited<ReturnType<typeof listComments>>[number];

export interface CommentInput {
  body?: string;
  path?: string;
  side?: string;
  line?: number;
}

// A general comment, or a line comment when path is set. Anyone who can read the repo can comment.
export async function addComment(
  viewer: Viewer | null,
  mr: MergeRequest,
  input: CommentInput,
) {
  if (!viewer) return fail(401, "Log in to continue");
  const body = (input.body ?? "").trim();
  if (body === "" || body.length > 20_000)
    return fail(400, "Write a comment, up to 20000 characters");
  const path = input.path ?? "";
  const line = input.line ?? 0;
  const side = input.side ?? "";
  if (path && ((side !== "old" && side !== "new") || !(line >= 1)))
    return fail(
      400,
      "A line comment needs a side (old or new) and a line number",
    );
  const now = new Date();
  await withTransaction(function* (tx) {
    yield* run(
      tx.insert(mrComments).values({
        mrId: mr.id,
        authorId: viewer.id,
        body,
        path,
        side: path && (side === "old" || side === "new") ? side : "",
        line: path ? Math.floor(line) : 0,
        commitSha: mr.headSha,
        createdAt: now,
      }),
    );
    yield* run(
      tx
        .update(mergeRequests)
        .set({ updatedAt: now })
        .where(eq(mergeRequests.id, mr.id)),
    );
  });
  return { ok: true as const };
}

// The author removes their own comment. A repo admin can remove any comment.
export async function deleteComment(
  viewer: Viewer | null,
  role: Role,
  mr: MergeRequest,
  commentId: number,
) {
  if (!viewer) return fail(401, "Log in to continue");
  const own = roleAtLeast(role, "admin")
    ? undefined
    : eq(mrComments.authorId, viewer.id);
  await db
    .delete(mrComments)
    .where(and(eq(mrComments.id, commentId), eq(mrComments.mrId, mr.id), own));
  return { ok: true as const };
}

export async function listApprovals(mrId: number) {
  const rows = await db
    .select({
      username: user.username,
      headSha: mrApprovals.headSha,
      createdAt: mrApprovals.createdAt,
    })
    .from(mrApprovals)
    .innerJoin(user, eq(user.id, mrApprovals.userId))
    .where(eq(mrApprovals.mrId, mrId))
    .orderBy(asc(mrApprovals.createdAt));
  return rows.map((r) => ({
    username: r.username ?? "",
    headSha: r.headSha,
    createdAt: seconds(r.createdAt),
  }));
}

// Approving needs write access, and the author cannot approve their own merge request.
export async function setApproval(
  viewer: Viewer | null,
  role: Role,
  mr: MergeRequest,
  approve: boolean,
) {
  if (!viewer) return fail(401, "Log in to continue");
  if (!approve) {
    await db
      .delete(mrApprovals)
      .where(
        and(eq(mrApprovals.mrId, mr.id), eq(mrApprovals.userId, viewer.id)),
      );
    return { ok: true as const };
  }
  if (!roleAtLeast(role, "write")) return fail(403, "You do not have access");
  if (mr.authorId === viewer.id)
    return fail(400, "You cannot approve your own merge request");
  if (mr.state !== "open")
    return fail(400, "Only an open merge request can be approved");
  const now = new Date();
  await db
    .insert(mrApprovals)
    .values({
      mrId: mr.id,
      userId: viewer.id,
      headSha: mr.headSha,
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: [mrApprovals.mrId, mrApprovals.userId],
      set: { headSha: mr.headSha, createdAt: now },
    });
  return { ok: true as const };
}

// Keeps open merge requests in step with their branches. A new commit on the source updates the
// merge request. When the target gets the source's commits, for example by a merge on the command
// line, the merge request becomes merged.
export async function syncAfterPush(repo: Repo, changes: RefChange[]) {
  const touched = new Set(
    changes
      .filter((c) => c.ref.startsWith("refs/heads/"))
      .map((c) => c.ref.slice("refs/heads/".length)),
  );
  const events: { mr: MergeRequest; action: MrAction }[] = [];
  if (touched.size === 0) return events;
  const now = new Date();
  for (const mr of await listMrs(repo.id, "open")) {
    if (!touched.has(mr.sourceBranch) && !touched.has(mr.targetBranch))
      continue;
    const [head, target] = await Promise.all([
      branchSha(repo.dir, mr.sourceBranch),
      branchSha(repo.dir, mr.targetBranch),
    ]);
    if (!head || !target) continue;
    const base = await mergeBase(repo.dir, target, head);
    if (base === head) {
      // The stored baseSha is from before the merge, so the merge request still shows its diff.
      await db
        .update(mergeRequests)
        .set({ state: "merged", headSha: head, closedAt: now, updatedAt: now })
        .where(eq(mergeRequests.id, mr.id));
      events.push({
        mr: { ...mr, state: "merged", headSha: head },
        action: "merged",
      });
      continue;
    }
    if (head === mr.headSha && base === mr.baseSha) continue;
    await db
      .update(mergeRequests)
      .set({ headSha: head, baseSha: base, updatedAt: now })
      .where(eq(mergeRequests.id, mr.id));
    if (head !== mr.headSha)
      events.push({
        mr: { ...mr, headSha: head, baseSha: base },
        action: "updated",
      });
  }
  return events;
}
