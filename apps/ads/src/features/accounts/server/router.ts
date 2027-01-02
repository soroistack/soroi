import { z } from "zod/v4";
import {
  accountsWithAccess,
  disconnectAccount,
} from "~/features/accounts/server/service";
import {
  connectGoogleAccount,
  googleChoices,
} from "~/features/google/server/accounts";
import { dropUnusedLogin, findLogin } from "~/features/google/server/logins";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const loginInput = z.object({ loginId: z.uuid() });

export const accountsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    accountsWithAccess(ctx.db, ctx.workspace.id),
  ),

  googleChoices: memberProcedure
    .input(loginInput)
    .query(({ ctx, input }) =>
      googleChoices(ctx.db, ctx.workspace.id, input.loginId),
    ),

  connectGoogle: memberProcedure
    .input(loginInput.extend({ externalId: z.string().max(20) }))
    .mutation(({ ctx, input }) =>
      connectGoogleAccount(ctx.db, { ...ctx.actor, ...input }),
    ),

  leaveGoogle: memberProcedure
    .input(loginInput)
    .mutation(async ({ ctx, input }) => {
      const login = await findLogin(ctx.db, ctx.workspace.id, input.loginId);
      await dropUnusedLogin(ctx.db, login.id);
    }),

  disconnect: memberProcedure
    .input(z.object({ accountId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      disconnectAccount(ctx.db, ctx.workspace.id, input.accountId),
    ),
});
