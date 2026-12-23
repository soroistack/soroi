import { z } from "zod/v4";
import { metaReady } from "~/features/channels/server/graph";
import {
  connectLoginAccount,
  loginAccounts,
} from "~/features/channels/server/login";
import {
  disconnectChannel,
  listChannels,
} from "~/features/channels/server/service";
import { env } from "~/platform/env";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const channelsRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    channels: await listChannels(ctx.db, ctx.actor.workspaceId),
    canConnect: ctx.actor.isAdmin,
    ready: metaReady && Boolean(env.META_LOGIN_CONFIG_ID),
  })),
  loginAccounts: adminProcedure.query(({ ctx }) =>
    loginAccounts(ctx.headers, ctx.actor),
  ),
  connect: adminProcedure
    .input(z.object({ externalId: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      connectLoginAccount(ctx.db, ctx.headers, ctx.actor, input.externalId),
    ),
  disconnect: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      disconnectChannel(ctx.db, ctx.actor, input.id),
    ),
});
