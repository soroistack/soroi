import type { Viewer } from "~/features/accounts/accounts";
import type { Role } from "~/features/repos/repos";
import type { Repo } from "~/features/repos/server/service";
import { z } from "zod/v4";
import { rangeDiff } from "~/features/browse/server/diff";
import {
  rangeCount,
  rangeFileCount,
  rangeLog,
} from "~/features/browse/server/log";
import { renderComment } from "~/features/browse/server/markdown";
import { branches, branchSha, mergeBase } from "~/features/browse/server/refs";
import { combine } from "~/features/checks/checks";
import { statusesFor, summaries } from "~/features/checks/server/service";
import {
  mergeRequestEvent,
  refsChanged,
} from "~/features/events/server/service";
import {
  linkedApprove,
  linkedComment,
  linkedCore,
  linkedCreate,
  linkedList,
  linkedMerge,
  linkedOpenNumber,
  linkedUpdate,
} from "~/features/linked/server/merge-requests";
import { MR_STATES } from "~/features/merge-requests/merge-requests";
import {
  addComment,
  checkMerge,
  countByState,
  createMr,
  deleteComment,
  getMr,
  listApprovals,
  listComments,
  listMrs,
  mergeMr,
  mrRange,
  openMrNumber,
  setApproval,
  updateMr,
} from "~/features/merge-requests/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { defaultBranch, findRepo } from "~/features/repos/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  publicProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });
const mrInput = repoInput.extend({ number: z.number().int() });

async function readable(viewer: Viewer | null, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) throw trpcError("NOT_FOUND", "Not found");
  return found;
}

// A linked repo's merge requests live on GitHub or GitLab, so its actions take another path.
async function linkedRepo(
  viewer: Viewer | null,
  input: z.infer<typeof repoInput>,
) {
  const found = await readable(viewer, input.ns, input.name);
  return found.repo.linkProvider ? found : null;
}

async function withMr(viewer: Viewer | null, input: z.infer<typeof mrInput>) {
  const found = await readable(viewer, input.ns, input.name);
  const mr = await getMr(found.repo.id, input.number);
  if (!mr) throw trpcError("NOT_FOUND", "Not found");
  return { ...found, mr };
}

// The parts of a merge request page that differ between PlainGit's own merge requests and the
// pull requests of a linked repo.
async function localCore(
  repo: Repo,
  role: Role,
  viewer: Viewer | null,
  number: number,
) {
  const mr = await getMr(repo.id, number);
  if (!mr) throw trpcError("NOT_FOUND", "Not found");
  const [comments, approvals, range] = await Promise.all([
    listComments(mr.id),
    listApprovals(mr.id),
    mrRange(repo.dir, mr),
  ]);
  const mergeability =
    mr.state === "open" ? await checkMerge(repo.dir, mr) : null;
  const isAuthor = Boolean(viewer && mr.authorId === viewer.id);
  const canWrite = roleAtLeast(role, "write");
  return {
    mergeRequest: { ...mr, external: null },
    comments,
    approvals,
    base: range.base,
    head: range.head,
    mergeability: mergeability
      ? {
          state: mergeability.state,
          conflicts: mergeability.conflicts,
          message: "",
        }
      : null,
    canEdit: canWrite || isAuthor,
    canMerge: canWrite && !repo.mirrorUrl,
    canApprove: canWrite && !isAuthor,
    canComment: Boolean(viewer),
    canLineComment: Boolean(viewer),
    approvedByViewer:
      Boolean(viewer) && approvals.some((a) => a.username === viewer?.username),
    actingAs: null as { login: string; own: boolean } | null,
  };
}

export const mergeRequestsRouter = createTRPCRouter({
  list: publicProcedure
    .input(repoInput.extend({ state: z.enum([...MR_STATES, "all"]) }))
    .query(async ({ ctx, input }) => {
      const { repo } = await readable(ctx.viewer, input.ns, input.name);
      const state = input.state === "all" ? undefined : input.state;
      let mergeRequests;
      let counts;
      if (repo.linkProvider) {
        const res = await linkedList(repo, ctx.viewer, state);
        if (!res.ok) throw failure(res);
        ({ mergeRequests, counts } = res);
      } else {
        const [list, byState] = await Promise.all([
          listMrs(repo.id, state),
          countByState(repo.id),
        ]);
        mergeRequests = list.map((m) => ({ ...m, external: null }));
        counts = byState;
      }
      const statuses = await summaries(
        repo.id,
        mergeRequests.map((m) => m.headSha),
      );
      return { state: input.state, mergeRequests, counts, statuses };
    }),

  // The form for a new merge request, with the commits and changes it would bring.
  draft: protectedProcedure
    .input(
      repoInput.extend({
        source: z.string().default(""),
        target: z.string().default(""),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { repo, role } = await readable(ctx.viewer, input.ns, input.name);
      if (!roleAtLeast(role, "write") || repo.mirrorUrl)
        throw trpcError("NOT_FOUND", "Not found");
      const target = input.target || (await defaultBranch(repo.dir));
      let source = input.source;
      if (!source) {
        source =
          (await branches(repo.dir)).find((b) => b.name !== target)?.name ?? "";
      }
      const [head, targetSha] = await Promise.all([
        source ? branchSha(repo.dir, source) : "",
        target ? branchSha(repo.dir, target) : "",
      ]);
      const empty = {
        source,
        target,
        commits: [] as Awaited<ReturnType<typeof rangeLog>>,
        diff: null as Awaited<ReturnType<typeof rangeDiff>> | null,
        existing: null as number | null,
      };
      if (!head || !targetSha || source === target) return empty;
      const base = await mergeBase(repo.dir, targetSha, head);
      const commits = await rangeLog(repo.dir, targetSha, head, 250);
      const diff =
        commits.length > 0 && base
          ? await rangeDiff(repo.dir, base, head)
          : null;
      const existing = repo.linkProvider
        ? await linkedOpenNumber(repo, ctx.viewer, source, target)
        : await openMrNumber(repo.id, source, target);
      return { ...empty, commits, diff, existing };
    }),

  page: publicProcedure
    .input(
      mrInput.extend({ tab: z.enum(["conversation", "commits", "changes"]) }),
    )
    .query(async ({ ctx, input }) => {
      const { repo, role } = await readable(ctx.viewer, input.ns, input.name);
      let core;
      if (repo.linkProvider) {
        const res = await linkedCore(repo, role, ctx.viewer, input.number);
        if (!res.ok) throw failure(res);
        const { ok: _ok, ...rest } = res;
        core = rest;
      } else core = await localCore(repo, role, ctx.viewer, input.number);
      const { base, head } = core;
      const [checks, commitCount, fileCount] = await Promise.all([
        statusesFor(repo.id, head),
        rangeCount(repo.dir, base, head),
        rangeFileCount(repo.dir, base, head),
      ]);
      let diff: Awaited<ReturnType<typeof rangeDiff>> | null = null;
      let commits: Awaited<ReturnType<typeof rangeLog>> = [];
      let statuses: Record<string, string> = {};
      if (base && head && input.tab === "changes")
        diff = await rangeDiff(repo.dir, base, head);
      if (base && head && input.tab === "commits") {
        commits = await rangeLog(repo.dir, base, head, 250);
        statuses = await summaries(
          repo.id,
          commits.map((c) => c.sha),
        );
      }
      return {
        ...core,
        descriptionHtml: renderComment(core.mergeRequest.description),
        commitCount,
        fileCount,
        checks,
        checkState: combine(checks.map((c) => c.state)),
        headSha: head,
        diff,
        commits,
        statuses,
      };
    }),

  create: protectedProcedure
    .input(
      repoInput.extend({
        title: z.string(),
        description: z.string(),
        sourceBranch: z.string(),
        targetBranch: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { repo, role } = await readable(ctx.viewer, input.ns, input.name);
      if (repo.linkProvider) {
        const linked = await linkedCreate(repo, role, ctx.viewer, input);
        if (!linked.ok) throw failure(linked);
        return { number: linked.mr.number };
      }
      const res = await createMr(repo, role, ctx.viewer, input);
      if (!res.ok) throw failure(res);
      await mergeRequestEvent(repo, ctx.viewer, res.mr, "opened");
      return { number: res.mr.number };
    }),

  setState: protectedProcedure
    .input(mrInput.extend({ state: z.enum(["open", "closed"]) }))
    .mutation(async ({ ctx, input }) => {
      const linked = await linkedRepo(ctx.viewer, input);
      if (linked) {
        const res = await linkedUpdate(
          linked.repo,
          linked.role,
          ctx.viewer,
          input.number,
          { state: input.state },
        );
        if (!res.ok) throw failure(res);
        return { ok: true };
      }
      const { repo, role, mr } = await withMr(ctx.viewer, input);
      const res = await updateMr(repo, role, ctx.viewer, mr, {
        state: input.state,
      });
      if (!res.ok) throw failure(res);
      const fresh = await getMr(repo.id, mr.number);
      if (res.action && fresh)
        await mergeRequestEvent(repo, ctx.viewer, fresh, res.action);
      return { ok: true };
    }),

  merge: protectedProcedure
    .input(mrInput.extend({ deleteSource: z.boolean(), squash: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const linked = await linkedRepo(ctx.viewer, input);
      if (linked) {
        const res = await linkedMerge(
          linked.repo,
          linked.role,
          ctx.viewer,
          input.number,
          input,
        );
        if (!res.ok) throw failure(res);
        return { ok: true };
      }
      const { repo, role, mr } = await withMr(ctx.viewer, input);
      const res = await mergeMr(repo, role, ctx.viewer, mr, input);
      if (!res.ok) throw failure(res);
      await refsChanged(repo, ctx.viewer, res.changes);
      const fresh = await getMr(repo.id, mr.number);
      if (fresh) await mergeRequestEvent(repo, ctx.viewer, fresh, "merged");
      return { ok: true };
    }),

  comment: protectedProcedure
    .input(
      mrInput.extend({
        body: z.string(),
        path: z.string().optional(),
        side: z.enum(["old", "new"]).optional(),
        line: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const linked = await linkedRepo(ctx.viewer, input);
      if (linked) {
        const res = await linkedComment(
          linked.repo,
          linked.role,
          ctx.viewer,
          input.number,
          input,
        );
        if (!res.ok) throw failure(res);
        return { ok: true };
      }
      const { mr } = await withMr(ctx.viewer, input);
      const res = await addComment(ctx.viewer, mr, input);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  deleteComment: protectedProcedure
    .input(mrInput.extend({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const { role, mr } = await withMr(ctx.viewer, input);
      const res = await deleteComment(ctx.viewer, role, mr, input.id);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  approve: protectedProcedure
    .input(mrInput.extend({ approve: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const linked = await linkedRepo(ctx.viewer, input);
      if (linked) {
        const res = await linkedApprove(
          linked.repo,
          linked.role,
          ctx.viewer,
          input.number,
          input.approve,
        );
        if (!res.ok) throw failure(res);
        return { ok: true };
      }
      const { role, mr } = await withMr(ctx.viewer, input);
      const res = await setApproval(ctx.viewer, role, mr, input.approve);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
