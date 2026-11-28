import type { Viewer } from "~/features/accounts/accounts";
import type { External } from "~/features/linked/linked";
import type { Acting } from "~/features/linked/server/accounts";
import type {
  ProviderOps,
  RemotePr,
  Res,
} from "~/features/linked/server/provider";
import type { MrState } from "~/features/merge-requests/merge-requests";
import type { MergeRequest } from "~/features/merge-requests/server/service";
import type { Role } from "~/features/repos/repos";
import type { Failure, Repo } from "~/features/repos/server/service";
import { renderComment } from "~/features/browse/server/markdown";
import { branchSha, mergeBase } from "~/features/browse/server/refs";
import { providerName } from "~/features/integrations/integrations";
import {
  actingAccount,
  goneMessage,
  linkAccount,
} from "~/features/linked/server/accounts";
import { providerOps } from "~/features/linked/server/ops";
import { ensureCommit, syncLinked } from "~/features/linked/server/sync";
import { titleMessage } from "~/features/merge-requests/merge-requests";
import { roleAtLeast } from "~/features/repos/repos";
import { git } from "~/platform/git";

// The merge requests of a linked repo are the original's pull requests (GitHub) or merge requests
// (GitLab). PlainGit stores none of them. It shows them in the shape of its own merge requests, plus
// where they live, so the same pages, API v1 and MCP tools work. Changes go through the provider's API
// with the viewer's own account for that server, or else the account that linked the repo.

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

export type LinkedMr = MergeRequest & { external: External };

// The open pull requests from the last list, for the repo header and the recent branch banner. Lists
// refresh it: the merge request page, the API and the sync timer.
const openCache = new Map<number, { count: number; sources: string[] }>();

function present(repo: Repo, pr: RemotePr): LinkedMr {
  return {
    id: pr.number,
    repoId: repo.id,
    authorId: null,
    number: pr.number,
    title: pr.title,
    description: pr.description,
    sourceBranch: pr.sourceBranch,
    targetBranch: pr.targetBranch,
    state: pr.state,
    author: pr.author,
    headSha: pr.headSha,
    baseSha: pr.baseSha,
    mergeSha: pr.mergeSha,
    mergedBy: pr.mergedBy,
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt,
    closedAt: pr.closedAt,
    external: {
      provider: repo.linkProvider === "gitlab" ? "gitlab" : "github",
      number: pr.number,
      url: pr.url,
    },
  };
}

const opsFor = (repo: Repo, acting: Acting) =>
  providerOps(acting.account, {
    path: repo.linkPath,
    projectId: repo.linkProjectId,
  });

async function acting(repo: Repo, viewer: Viewer | null) {
  const a = await actingAccount(repo, viewer);
  return a
    ? { ok: true as const, acting: a, ops: opsFor(repo, a) }
    : fail(400, goneMessage(repo));
}

// Reads go through the viewer's own account first. When it cannot see the original, the account that
// linked the repo reads instead, because the viewer can already read the repo in PlainGit.
async function read<T>(
  repo: Repo,
  viewer: Viewer | null,
  run: (ops: ProviderOps) => Promise<Res<T>>,
): Promise<Res<T>> {
  const a = await acting(repo, viewer);
  if (!a.ok) return a;
  const first = await run(a.ops);
  if (
    first.ok ||
    !a.acting.own ||
    (first.status !== 403 && first.status !== 404)
  )
    return first;
  const link = await linkAccount(repo);
  return link ? run(opsFor(repo, { account: link, own: false })) : first;
}

export async function linkedList(
  repo: Repo,
  viewer: Viewer | null,
  state?: MrState,
) {
  const res = await read(repo, viewer, (ops) => ops.list());
  if (!res.ok) return res;
  const counts: Record<MrState, number> = { open: 0, merged: 0, closed: 0 };
  for (const pr of res.data) counts[pr.state]++;
  openCache.set(repo.id, {
    count: counts.open,
    sources: res.data
      .filter((pr) => pr.state === "open")
      .map((pr) => pr.sourceBranch),
  });
  const list = res.data
    .filter((pr) => !state || pr.state === state)
    .map((pr) => present(repo, pr));
  return { ok: true as const, mergeRequests: list, counts };
}

// The open pull requests, from the cache when it has them. A failed list counts none.
export async function linkedOpen(repo: Repo, viewer: Viewer | null) {
  const cached = openCache.get(repo.id);
  if (cached) return cached;
  const res = await linkedList(repo, viewer);
  // A failing provider is not asked again on every page until the next list.
  if (!res.ok) openCache.set(repo.id, { count: 0, sources: [] });
  return openCache.get(repo.id) ?? { count: 0, sources: [] };
}

export async function linkedGet(repo: Repo, viewer: Viewer | null, n: number) {
  if (!Number.isSafeInteger(n) || n < 1) return fail(404, "Not found");
  const res = await read(repo, viewer, (ops) => ops.get(n));
  if (!res.ok) return res.status === 404 ? fail(404, "Not found") : res;
  return { ok: true as const, pr: res.data, mr: present(repo, res.data) };
}

export async function linkedComments(
  repo: Repo,
  viewer: Viewer | null,
  n: number,
) {
  const res = await read(repo, viewer, (ops) => ops.comments(n));
  if (!res.ok) return res;
  return {
    ok: true as const,
    comments: res.data.map((c) => ({ ...c, html: renderComment(c.body) })),
  };
}

const hasCommit = async (dir: string, sha: string) =>
  Boolean(sha) &&
  (await git(dir, ["cat-file", "-e", "--end-of-options", `${sha}^{commit}`]))
    .ok;

// The pull request's page: the provider's data, and the commits and changes from the local copy. An open
// one compares its head with the target branch; a merged or closed one with the provider's base.
export async function linkedCore(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  n: number,
) {
  const got = await linkedGet(repo, viewer, n);
  if (!got.ok) return got;
  const { pr, mr } = got;
  await ensureCommit(repo, pr.headSha);
  const [comments, approvals, a] = await Promise.all([
    linkedComments(repo, viewer, n),
    read(repo, viewer, (ops) => ops.approvals(n)),
    actingAccount(repo, viewer),
  ]);
  const head = (await hasCommit(repo.dir, pr.headSha)) ? pr.headSha : "";
  let base = "";
  if (head && pr.state === "open") {
    const target = await branchSha(repo.dir, pr.targetBranch);
    if (target) base = await mergeBase(repo.dir, target, head);
  }
  if (head && !base && (await hasCommit(repo.dir, pr.baseSha)))
    base = await mergeBase(repo.dir, pr.baseSha, head);
  let conflicts: string[] = [];
  if (pr.state === "open" && pr.mergeable.state === "conflict" && base) {
    const target = await branchSha(repo.dir, pr.targetBranch);
    const res = target
      ? await git(
          repo.dir,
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
        )
      : null;
    if (res && !res.ok && res.code === 1)
      conflicts = res.stdout
        .toString("utf8")
        .trim()
        .split("\n")
        .slice(1)
        .filter(Boolean);
  }
  const canWrite = roleAtLeast(role, "write");
  const acting = a?.account.login ?? "";
  const approvalList = approvals.ok ? approvals.data : [];
  return {
    ok: true as const,
    mergeRequest: mr,
    comments: comments.ok ? comments.comments : [],
    approvals: approvalList,
    base,
    head,
    mergeability: pr.state === "open" ? { ...pr.mergeable, conflicts } : null,
    canEdit: canWrite,
    canMerge: canWrite,
    // The provider decides the rest, like GitHub refusing an approval of your own pull request.
    canApprove: canWrite,
    canComment: Boolean(viewer) && (canWrite || Boolean(a?.own)),
    canLineComment: false,
    approvedByViewer:
      Boolean(acting) && approvalList.some((x) => x.username === acting),
    actingAs: a ? { login: acting, own: a.own } : null,
  };
}

const needWrite = (viewer: Viewer | null, role: Role) =>
  !viewer
    ? fail(401, "Log in to continue")
    : !roleAtLeast(role, "write")
      ? fail(403, "You do not have access")
      : null;

export interface LinkedCreate {
  title?: string;
  description?: string;
  sourceBranch?: string;
  targetBranch?: string;
}

// Opens a pull request from a branch that is already on the original, because every push went there first.
export async function linkedCreate(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  input: LinkedCreate,
) {
  const denied = needWrite(viewer, role);
  if (denied) return denied;
  const title = (input.title ?? "").trim();
  if (title === "" || title.length > 255) return fail(400, titleMessage);
  const source = input.sourceBranch ?? "";
  const target = input.targetBranch ?? "";
  if (!source || source === target)
    return fail(400, "Pick two different branches");
  const [head, targetSha] = await Promise.all([
    branchSha(repo.dir, source),
    target ? branchSha(repo.dir, target) : "",
  ]);
  if (!head || !targetSha) return fail(400, "Both branches must exist");
  const a = await acting(repo, viewer);
  if (!a.ok) return a;
  openCache.delete(repo.id);
  const created = await a.ops.create({
    title,
    description: (input.description ?? "").trim(),
    source,
    target,
  });
  if (!created.ok) return created;
  const got = await linkedGet(repo, viewer, created.data);
  return got.ok ? { ok: true as const, mr: got.mr } : got;
}

export interface LinkedUpdate {
  title?: string;
  description?: string;
  state?: string;
}

export async function linkedUpdate(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  n: number,
  input: LinkedUpdate,
) {
  const denied = needWrite(viewer, role);
  if (denied) return denied;
  const got = await linkedGet(repo, viewer, n);
  if (!got.ok) return got;
  const changes: {
    title?: string;
    description?: string;
    state?: "open" | "closed";
  } = {};
  if (input.title !== undefined) {
    const title = input.title.trim();
    if (title === "" || title.length > 255) return fail(400, titleMessage);
    changes.title = title;
  }
  if (input.description !== undefined)
    changes.description = input.description.trim();
  if (input.state !== undefined && input.state !== got.pr.state) {
    if (got.pr.state === "merged")
      return fail(400, "A merged merge request cannot change state");
    if (input.state !== "open" && input.state !== "closed")
      return fail(400, "State must be open or closed");
    changes.state = input.state;
  }
  if (Object.keys(changes).length > 0) {
    const a = await acting(repo, viewer);
    if (!a.ok) return a;
    openCache.delete(repo.id);
    const res = await a.ops.update(n, changes);
    if (!res.ok) return res;
  }
  const fresh = await linkedGet(repo, viewer, n);
  return fresh.ok ? { ok: true as const, mr: fresh.mr } : fresh;
}

export interface LinkedMerge {
  squash?: boolean;
  deleteSource?: boolean;
}

// Merges on the original, then fetches, so PlainGit shows the merge at once. The fetch runs the steps of a
// push for the merging user, like an in-app merge.
export async function linkedMerge(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  n: number,
  input: LinkedMerge,
) {
  const denied = needWrite(viewer, role);
  if (denied) return denied;
  const got = await linkedGet(repo, viewer, n);
  if (!got.ok) return got;
  if (got.pr.state !== "open")
    return fail(400, "Only an open merge request can be merged");
  const a = await acting(repo, viewer);
  if (!a.ok) return a;
  openCache.delete(repo.id);
  const res = await a.ops.merge(got.pr, {
    squash: input.squash === true,
    deleteSource: input.deleteSource === true,
  });
  if (!res.ok) {
    // GitLab says "cannot be merged" with 405, 406 or 422, GitHub with 405.
    const said = (res as { providerStatus?: number }).providerStatus ?? 0;
    return [405, 406, 409, 422].includes(said)
      ? { ...res, status: 409 as const }
      : res;
  }
  await syncLinked(repo, { actor: viewer });
  const fresh = await linkedGet(repo, viewer, n);
  return fresh.ok ? { ok: true as const, mr: fresh.mr } : fresh;
}

// Posts a general comment. A shared account shows its owner as the author on the provider, so a line
// names the PlainGit user who wrote it.
export async function linkedComment(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  n: number,
  input: { body?: string; path?: string },
) {
  if (!viewer) return fail(401, "Log in to continue");
  if (input.path)
    return fail(
      400,
      `Line comments are read only here. Comment on the line on ${providerName(repo.linkProvider === "gitlab" ? "gitlab" : "github")}`,
    );
  const body = (input.body ?? "").trim();
  if (body === "" || body.length > 20_000)
    return fail(400, "Write a comment, up to 20000 characters");
  const a = await acting(repo, viewer);
  if (!a.ok) return a;
  if (!a.acting.own && !roleAtLeast(role, "write"))
    return fail(403, "You do not have access");
  const text = a.acting.own
    ? body
    : `${body}\n\n_Written by ${viewer.username} in PlainGit._`;
  return a.ops.comment(n, text);
}

export async function linkedApprove(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  n: number,
  approve: boolean,
) {
  const denied = needWrite(viewer, role);
  if (denied) return denied;
  const got = await linkedGet(repo, viewer, n);
  if (!got.ok) return got;
  if (got.pr.state !== "open")
    return fail(400, "Only an open merge request can be approved");
  const a = await acting(repo, viewer);
  if (!a.ok) return a;
  return a.ops.approve(got.pr, approve);
}

// The number of an open pull request that already merges these branches, for the new merge request form.
export async function linkedOpenNumber(
  repo: Repo,
  viewer: Viewer | null,
  source: string,
  target: string,
) {
  const res = await linkedList(repo, viewer, "open");
  if (!res.ok) return null;
  return (
    res.mergeRequests.find(
      (m) => m.sourceBranch === source && m.targetBranch === target,
    )?.number ?? null
  );
}
