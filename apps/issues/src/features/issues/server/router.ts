import { z } from "zod/v4";
import {
  commentInput,
  createIssueInput,
  moveIssueInput,
  updateIssueInput,
} from "~/features/issues/issues";
import {
  addComment,
  boardIssues,
  boardTextMatches,
  createIssue,
  deleteComment,
  deleteIssue,
  editComment,
  issueByRef,
  moveIssue,
  updateIssue,
} from "~/features/issues/server/service";
import { canManage } from "~/features/workspaces/workspaces";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const issuesRouter = createTRPCRouter({
  board: workspaceProcedure.query(({ ctx }) => boardIssues(ctx.workspace.id)),

  search: workspaceProcedure
    .input(z.object({ text: z.string().max(200) }))
    .query(({ ctx, input }) => boardTextMatches(ctx.workspace.id, input.text)),

  get: workspaceProcedure
    .input(z.object({ ref: z.string() }))
    .query(({ ctx, input }) => issueByRef(ctx.workspace.id, input.ref)),

  // Returns the full issue, so the client opens it from the cache without a second request.
  create: workspaceProcedure
    .input(createIssueInput)
    .mutation(async ({ ctx, input }) => {
      const created = await createIssue(ctx.workspace.id, ctx.viewer.id, input);
      return issueByRef(ctx.workspace.id, created.identifier);
    }),

  update: workspaceProcedure
    .input(updateIssueInput)
    .mutation(({ ctx, input }) =>
      updateIssue(ctx.workspace.id, ctx.viewer.id, input),
    ),

  move: workspaceProcedure
    .input(moveIssueInput)
    .mutation(({ ctx, input }) =>
      moveIssue(ctx.workspace.id, ctx.viewer.id, input),
    ),

  delete: workspaceProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteIssue(ctx.workspace.id, input.id)),

  comment: workspaceProcedure
    .input(commentInput)
    .mutation(({ ctx, input }) =>
      addComment(ctx.workspace.id, ctx.viewer.id, input),
    ),

  editComment: workspaceProcedure
    .input(z.object({ id: z.uuid(), body: commentInput.shape.body }))
    .mutation(({ ctx, input }) =>
      editComment(ctx.workspace.id, ctx.viewer.id, input),
    ),

  deleteComment: workspaceProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      deleteComment(
        ctx.workspace.id,
        ctx.viewer.id,
        canManage(ctx.workspace.role),
        input.id,
      ),
    ),
});
