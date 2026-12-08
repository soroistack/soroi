import { z } from "zod/v4";
import {
  activity,
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  MAX_BODY,
  sendMessage,
} from "~/features/messages/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const cursor = z.number().int().positive().nullish();

export const messagesRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ channelId: z.uuid(), cursor }))
    .query(({ ctx, input }) => listMessages(ctx.db, ctx.actor, input)),
  thread: memberProcedure
    .input(z.object({ rootId: z.uuid() }))
    .query(({ ctx, input }) => getThread(ctx.db, ctx.actor, input.rootId)),
  activity: memberProcedure
    .input(z.object({ cursor }))
    .query(({ ctx, input }) => activity(ctx.db, ctx.actor, input)),
  send: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        channelId: z.uuid(),
        parentId: z.uuid().nullish(),
        body: z.string().max(MAX_BODY + 1000),
        attachmentIds: z.array(z.uuid()).max(10).optional(),
      }),
    )
    .mutation(({ ctx, input }) => sendMessage(ctx.db, ctx.actor, input)),
  edit: memberProcedure
    .input(z.object({ id: z.uuid(), body: z.string().max(MAX_BODY + 1000) }))
    .mutation(({ ctx, input }) => editMessage(ctx.db, ctx.actor, input)),
  delete: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await deleteMessage(ctx.db, ctx.actor, input.id);
      return { ok: true };
    }),
});
