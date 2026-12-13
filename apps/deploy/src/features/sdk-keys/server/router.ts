import { KEY_PRODUCTS } from "@soroi/suite/project-keys";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  createSdkKey,
  listSdkKeys,
  revokeSdkKey,
} from "~/features/sdk-keys/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

function userActor(user: { id: string; name?: string | null }) {
  return { type: "user" as const, id: user.id, label: user.name ?? null };
}

const managerProcedure = activeWorkspaceProcedure.use(({ ctx, next }) => {
  if (!canManageWorkspace(ctx.workspaceRole)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Owners and admins make and revoke keys.",
    });
  }
  return next();
});

export const sdkKeysRouter = createTRPCRouter({
  list: workspaceProcedure.query(async ({ ctx }) => ({
    workspaceName: ctx.workspace.name,
    canManage: canManageWorkspace(ctx.workspaceRole),
    keys: await listSdkKeys(ctx.workspace.id),
  })),

  create: managerProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Give the key a name.").max(80),
        products: z
          .array(z.enum(KEY_PRODUCTS))
          .min(1, "Pick at least one product."),
      }),
    )
    .mutation(({ ctx, input }) =>
      createSdkKey(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        name: input.name,
        products: input.products,
      }),
    ),

  revoke: managerProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const revoked = await revokeSdkKey(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        id: input.id,
      });
      if (!revoked) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such key." });
      }
      return { ok: true as const };
    }),
});
