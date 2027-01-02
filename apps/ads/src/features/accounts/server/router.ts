import { z } from "zod/v4";
import {
  connectDemoAccount,
  disconnectAccount,
  listAccounts,
} from "~/features/accounts/server/service";
import { PLATFORMS } from "~/features/platforms/platform";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const accountsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listAccounts(ctx.db, ctx.workspace.id),
  ),

  connectDemo: memberProcedure
    .input(
      z.object({
        platform: z.enum(PLATFORMS),
        name: z.string().trim().min(1, "Give the account a name.").max(80),
      }),
    )
    .mutation(({ ctx, input }) =>
      connectDemoAccount(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.actor.userId,
        ...input,
      }),
    ),

  disconnect: memberProcedure
    .input(z.object({ accountId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      disconnectAccount(ctx.db, ctx.workspace.id, input.accountId),
    ),
});
