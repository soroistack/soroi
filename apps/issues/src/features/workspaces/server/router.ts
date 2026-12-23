import { z } from "zod/v4";
import {
  createLabel,
  createState,
  createTeam,
  deleteLabel,
  deleteState,
  deleteTeam,
  moveState,
  renameTeam,
  updateState,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import {
  createStateInput,
  createTeamInput,
  labelInput,
  nameSchema,
  updateStateInput,
} from "~/features/workspaces/workspaces";
import {
  createTRPCRouter,
  manageProcedure,
  workspaceProcedure,
} from "~/platform/trpc";

// Workspace name, people, invites and deletion live in Soroi Account. Issues manages its teams, statuses and labels.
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

  createState: manageProcedure
    .input(createStateInput)
    .mutation(({ ctx, input }) => createState(ctx.workspace.id, input)),

  updateState: manageProcedure
    .input(updateStateInput)
    .mutation(({ ctx, input }) => updateState(ctx.workspace.id, input)),

  moveState: manageProcedure
    .input(z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) }))
    .mutation(({ ctx, input }) => moveState(ctx.workspace.id, input)),

  deleteState: manageProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteState(ctx.workspace.id, input.id)),
});
