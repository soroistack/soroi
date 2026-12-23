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
import {
  connectWhatsApp,
  whatsAppSetup,
} from "~/features/channels/server/whatsapp-signup";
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
    pagesReady: metaReady && Boolean(env.META_LOGIN_CONFIG_ID),
    whatsApp: whatsAppSetup(),
  })),
  loginAccounts: adminProcedure.query(({ ctx }) =>
    loginAccounts(ctx.headers, ctx.actor),
  ),
  connect: adminProcedure
    .input(z.object({ externalId: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      connectLoginAccount(ctx.db, ctx.headers, ctx.actor, input.externalId),
    ),
  connectWhatsApp: adminProcedure
    .input(
      z.object({
        code: z.string().min(1).max(2000),
        // They go into Graph API paths.
        wabaId: z.string().regex(/^\d{1,30}$/),
        phoneNumberId: z.string().regex(/^\d{1,30}$/),
        pin: z.string().regex(/^\d{6}$/, "The PIN has six digits."),
      }),
    )
    .mutation(({ ctx, input }) => connectWhatsApp(ctx.db, ctx.actor, input)),
  disconnect: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      disconnectChannel(ctx.db, ctx.actor, input.id),
    ),
});
