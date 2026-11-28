import { z } from "zod/v4";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  getStorageBoxDetail,
  listStorageBoxes,
  listStorageBoxTypes,
  refreshStorageBox,
  revealPassword,
} from "~/features/storage-boxes/server/service";
import {
  planStorageBoxInput,
  revealPasswordInput,
  STORAGE_BOX_OPERATIONS,
  storageBoxInput,
} from "~/features/storage-boxes/storage-boxes";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const storageBoxesRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listStorageBoxes(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ storageBoxId: z.string() }))
    .query(async ({ ctx, input }) => {
      const detail = await getStorageBoxDetail(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        storageBoxId: input.storageBoxId,
      });
      if (!detail) throw trpcError("NOT_FOUND", "Storage Box not found.");
      return detail;
    }),

  // Types with selling prices per location. Excludes VAT.
  types: workspaceProcedure.query(async () => {
    try {
      return await listStorageBoxTypes();
    } catch (error) {
      console.error("Storage Box types are not available", error);
      return [];
    }
  }),

  refresh: activeWorkspaceProcedure
    .input(storageBoxInput)
    .mutation(({ ctx, input }) =>
      refreshStorageBox(ctx.db, ctx.workspace.id, input.storageBoxId),
    ),

  // Returns a generated password once, then deletes it. Only its own user can reveal it.
  revealPassword: activeWorkspaceProcedure
    .input(revealPasswordInput)
    .mutation(async ({ ctx, input }) => {
      const revealed = await revealPassword(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        secretId: input.secretId,
      });
      if (!revealed) {
        throw trpcError(
          "NOT_FOUND",
          "This password was shown already. Reset it to get a new one.",
        );
      }
      return revealed;
    }),

  ...createPlanProcedures(planStorageBoxInput, STORAGE_BOX_OPERATIONS),
});
