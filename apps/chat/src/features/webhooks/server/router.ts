import { z } from "zod/v4";
import { WEBHOOK_KINDS } from "~/features/webhooks/server/schema";
import {
  createWebhook,
  deleteWebhook,
  listWebhooks,
  testWebhook,
} from "~/features/webhooks/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.object({ id: z.uuid() });

export const webhooksRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ channelId: z.uuid() }))
    .query(({ ctx, input }) =>
      listWebhooks(ctx.db, ctx.actor, input.channelId),
    ),
  create: memberProcedure
    .input(
      z.object({
        channelId: z.uuid(),
        kind: z.enum(WEBHOOK_KINDS),
        name: z.string().max(80),
        url: z.string().max(2000).nullish(),
      }),
    )
    .mutation(({ ctx, input }) => createWebhook(ctx.db, ctx.actor, input)),
  delete: memberProcedure.input(id).mutation(async ({ ctx, input }) => {
    await deleteWebhook(ctx.db, ctx.actor, input.id);
    return { ok: true };
  }),
  test: memberProcedure
    .input(id)
    .mutation(({ ctx, input }) => testWebhook(ctx.db, ctx.actor, input.id)),
});
