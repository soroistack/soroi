import type { Viewer } from "~/features/accounts/accounts";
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

async function withMr(viewer: Viewer | null, input: z.infer<typeof mrInput>) {
  const found = await readable(viewer, input.ns, input.name);
  const mr = await getMr(found.repo.id, input.number);
  if (!mr) throw trpcError("NOT_FOUND", "Not found");
  return { ...found, mr };
}

export const mergeRequestsRouter = createTRPCRouter({
  list: publicProcedure
    .input(repoInput.extend({ state: z.enum([...MR_STATES, "all"]) }))
    .query(async ({ ctx, input }) => {
      const { repo } = await readable(ctx.viewer, input.ns, input.name);
      const [mergeRequests, counts] = await Promise.all([
        listMrs(repo.id, input.state === "all" ? undefined : input.state),
        countByState(repo.id),
      ]);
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
      const existing = await openMrNumber(repo.id, source, target);
      return { ...empty, commits, diff, existing };
    }),

  page: publicProcedure
    .input(
      mrInput.extend({ tab: z.enum(["conversation", "commits", "changes"]) }),
    )
    .query(async ({ ctx, input }) => {
      const { repo, role, mr } = await withMr(ctx.viewer, input);
      const [comments, approvals, range] = await Promise.all([
        listComments(mr.id),
        listApprovals(mr.id),
        mrRange(repo.dir, mr),
      ]);
      const { base, head } = range;
      const [checks, commitCount, fileCount, mergeability] = await Promise.all([
        statusesFor(repo.id, head),
        rangeCount(repo.dir, base, head),
        rangeFileCount(repo.dir, base, head),
        mr.state === "open" ? checkMerge(repo.dir, mr) : null,
      ]);
      const isAuthor = Boolean(ctx.viewer && mr.authorId === ctx.viewer.id);
      const canWrite = roleAtLeast(role, "write");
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
        mergeRequest: mr,
        descriptionHtml: renderComment(mr.description),
        commitCount,
        fileCount,
        comments,
        approvals,
        checks,
        checkState: combine(checks.map((c) => c.state)),
        headSha: head,
        mergeability: mergeability
          ? { state: mergeability.state, conflicts: mergeability.conflicts }
          : null,
        diff,
        commits,
        statuses,
        canEdit: canWrite || isAuthor,
        canMerge: canWrite && !repo.mirrorUrl,
        canApprove: canWrite && !isAuthor,
        canComment: Boolean(ctx.viewer),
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
      const res = await createMr(repo, role, ctx.viewer, input);
      if (!res.ok) throw failure(res);
      await mergeRequestEvent(repo, ctx.viewer, res.mr, "opened");
      return { number: res.mr.number };
    }),

  setState: protectedProcedure
    .input(mrInput.extend({ state: z.enum(["open", "closed"]) }))
    .mutation(async ({ ctx, input }) => {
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
      const { role, mr } = await withMr(ctx.viewer, input);
      const res = await setApproval(ctx.viewer, role, mr, input.approve);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
