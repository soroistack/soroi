import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { branchOrNull } from "~/features/branches/branches";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import { loadBranchOverlay } from "~/features/branches/server/service";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import {
  getChangeSet,
  getKeyDetail,
  getSheet,
  listChangeSets,
} from "~/features/translations/server/queries";
import {
  editSchema,
  SHEET_PAGE_SIZE,
} from "~/features/translations/translations";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

// "main", "" and undefined all mean main.
const branchInput = z.string().max(60).optional();

async function overlayFor(db: DbOrTx, projectId: string, name?: string) {
  const branch = branchOrNull(name);
  if (!branch) return null;
  const overlay = await loadBranchOverlay(db, projectId, branch);
  if (!overlay) throw trpcError("NOT_FOUND", `Branch "${branch}" not found.`);
  return overlay;
}

export const translationsRouter = createTRPCRouter({
  sheet: projectProcedure
    .input(
      z.object({
        q: z.string().max(200).optional(),
        missing: z.string().optional(),
        changed: z.boolean().optional(),
        stale: z.boolean().optional(),
        branch: branchInput,
        limit: z.number().int().min(1).max(5000).default(SHEET_PAGE_SIZE),
      }),
    )
    .query(async ({ ctx, input }) =>
      getSheet(
        ctx.db,
        ctx.project.id,
        input,
        await overlayFor(ctx.db, ctx.project.id, input.branch),
      ),
    ),

  key: projectProcedure
    .input(z.object({ key: z.string(), branch: branchInput }))
    .query(async ({ ctx, input }) => {
      const detail = await getKeyDetail(
        ctx.db,
        ctx.project.id,
        input.key,
        await overlayFor(ctx.db, ctx.project.id, input.branch),
      );
      if (!detail) return null;
      return {
        ...detail,
        comments: detail.comments.map((comment) => ({
          ...comment,
          mine: comment.authorId === ctx.user.id,
        })),
      };
    }),

  save: projectProcedure
    .input(
      z.object({
        message: z.string().max(500).optional(),
        branch: branchInput,
        edits: z.array(editSchema).min(1).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const branch = branchOrNull(input.branch);
      const change = {
        projectId: ctx.project.id,
        actor: { userId: ctx.user.id, source: "web" as const },
        message: input.message,
        edits: input.edits,
      };
      const result = branch
        ? await applyBranchChanges(ctx.db, { ...change, branch })
        : await applyChanges(ctx.db, change);
      if (!result.ok) throw trpcError("BAD_REQUEST", failureMessage(result));
      return result;
    }),

  changes: projectProcedure
    .input(
      z.object({
        beforeNumber: z.number().int().optional(),
        branch: branchInput,
      }),
    )
    .query(({ ctx, input }) =>
      listChangeSets(ctx.db, ctx.project.id, {
        limit: 50,
        beforeNumber: input.beforeNumber,
        branch:
          input.branch === undefined ? undefined : branchOrNull(input.branch),
      }),
    ),

  change: projectProcedure
    .input(z.object({ number: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const found = await getChangeSet(ctx.db, ctx.project.id, input.number);
      if (!found)
        throw trpcError("NOT_FOUND", `Change #${input.number} not found.`);
      return found;
    }),
});
