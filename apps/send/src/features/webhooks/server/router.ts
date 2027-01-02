import { z } from "zod/v4";
import {
  createWebhook,
  listWebhooks,
  removeWebhook,
} from "~/features/webhooks/server/service";
import { WEBHOOK_EVENTS } from "~/features/webhooks/webhook-events";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const webhooksRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listWebhooks(ctx.db, ctx.actor)),
  create: adminProcedure
    .input(
      z.object({
        url: z.string().trim().min(1).max(500),
        events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
      }),
    )
    .mutation(({ ctx, input }) => createWebhook(ctx.db, ctx.actor, input)),
  remove: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => removeWebhook(ctx.db, ctx.actor, input.id)),
});
