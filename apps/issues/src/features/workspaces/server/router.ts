import { z } from "zod/v4";
import {
  createLabel,
  createTeam,
  deleteLabel,
  deleteTeam,
  renameTeam,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import {
  createTeamInput,
  labelInput,
  nameSchema,
} from "~/features/workspaces/workspaces";
import {
  createTRPCRouter,
  manageProcedure,
  workspaceProcedure,
} from "~/platform/trpc";

// Workspace name, people, invites and deletion live in Soroi Account. Issues manages its teams and labels.
export const workspacesRouter = createTRPCRouter({
  overview: workspaceProcedure.query(({ ctx }) =>
    workspaceOverview(ctx.workspace.id),
  ),

  createTeam: manageProcedure
    .input(createTeamInput)
    .mutation(({ ctx, input }) => createTeam(ctx.workspace.id, input)),

  renameTeam: manageProcedure
    .input(z.object({ id: z.uuid(), name: nameSchema }))
    .mutation(({ ctx, input }) => renameTeam(ctx.workspace.id, input)),

  deleteTeam: manageProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteTeam(ctx.workspace.id, input.id)),

  createLabel: workspaceProcedure
    .input(labelInput)
    .mutation(({ ctx, input }) => createLabel(ctx.workspace.id, input)),

  deleteLabel: manageProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteLabel(ctx.workspace.id, input.id)),
});
