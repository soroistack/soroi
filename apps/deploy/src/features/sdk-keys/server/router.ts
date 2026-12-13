import { KEY_PRODUCTS } from "@soroi/suite/project-keys";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { membershipOf } from "~/features/accounts/server/service";
import {
  createSdkKey,
  listSdkKeys,
  revokeSdkKey,
} from "~/features/sdk-keys/server/service";
import {
  canManageWorkspace,
  toWorkspaceRole,
} from "~/features/workspaces/workspaces";
import {
  createTRPCRouter,
  protectedProcedure,
  WORKSPACE_HEADER,
} from "~/platform/trpc";

// SDK keys belong to the Soroi workspace, not to Deploy. A workspace without Deploy enabled
// still makes keys, so this checks the membership only.
const memberProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const workspaceId =
    ctx.headers.get(WORKSPACE_HEADER) ?? ctx.session.session.workspaceId;
  const membership = workspaceId
    ? await membershipOf(ctx.user.id, workspaceId)
    : null;
  if (!workspaceId || !membership) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace in Soroi Account first.",
    });
  }
  return next({
    ctx: {
      workspaceId,
      workspaceName: membership.workspaceName,
      canManage: canManageWorkspace(toWorkspaceRole(membership.role)),
    },
  });
});

const managerProcedure = memberProcedure.use(({ ctx, next }) => {
  if (!ctx.canManage) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Owners and admins make and revoke keys.",
    });
  }
  return next();
});

export const sdkKeysRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    workspaceName: ctx.workspaceName,
    canManage: ctx.canManage,
    keys: await listSdkKeys(ctx.workspaceId),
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
      createSdkKey({
        workspaceId: ctx.workspaceId,
        userId: ctx.user.id,
        name: input.name,
        products: input.products,
      }),
    ),

  revoke: managerProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      if (!(await revokeSdkKey(ctx.workspaceId, input.id))) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such key." });
      }
      return { ok: true as const };
    }),
});
