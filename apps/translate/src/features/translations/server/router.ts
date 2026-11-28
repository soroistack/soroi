import { z } from "zod/v4";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import { publishDrafts } from "~/features/translations/server/publish-drafts";
import {
  getChangeSet,
  getKeyDetail,
  getSheet,
  listChangeSets,
  listDrafts,
} from "~/features/translations/server/queries";
import {
  editSchema,
  SHEET_PAGE_SIZE,
} from "~/features/translations/translations";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const translationsRouter = createTRPCRouter({
  sheet: projectProcedure
    .input(
      z.object({
        q: z.string().max(200).optional(),
        missing: z.string().optional(),
        drafts: z.boolean().optional(),
        stale: z.boolean().optional(),
        limit: z.number().int().min(1).max(5000).default(SHEET_PAGE_SIZE),
      }),
    )
    .query(({ ctx, input }) => getSheet(ctx.db, ctx.project.id, input)),

  key: projectProcedure
    .input(z.object({ key: z.string() }))
    .query(async ({ ctx, input }) => {
      const detail = await getKeyDetail(ctx.db, ctx.project.id, input.key);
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
        message: z.string(),
        edits: z.array(editSchema).min(1).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await applyChanges(ctx.db, {
        projectId: ctx.project.id,
        actor: { userId: ctx.user.id, source: "web" },
        message: input.message,
        edits: input.edits,
      });
      if (!result.ok) throw trpcError("BAD_REQUEST", failureMessage(result));
      return result;
    }),

  changes: projectProcedure
    .input(z.object({ beforeNumber: z.number().int().optional() }))
    .query(({ ctx, input }) =>
      listChangeSets(ctx.db, ctx.project.id, {
        limit: 50,
        beforeNumber: input.beforeNumber,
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

  drafts: projectProcedure.query(({ ctx }) =>
    listDrafts(ctx.db, ctx.project.id),
  ),

  publishDrafts: projectProcedure
    .input(
      z.object({
        group: z.string().nullable(),
        message: z.string().max(500).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      publishDrafts(ctx.db, {
        projectId: ctx.project.id,
        actor: { userId: ctx.user.id, source: "web" },
        group: input.group,
        message: input.message,
      }),
    ),
});
