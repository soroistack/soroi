import { z } from "zod/v4";
import {
  conversationCounts,
  getConversation,
  listConversations,
  MAX_BODY,
  replyToConversation,
  updateConversation,
} from "~/features/conversations/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const number = z.number().int().positive();

export const conversationsRouter = createTRPCRouter({
  list: memberProcedure
    .input(
      z.object({
        status: z.enum(["open", "closed", "all"]).default("open"),
        assignee: z.enum(["all", "me", "none"]).default("all"),
        query: z.string().max(200).optional(),
      }),
    )
    .query(({ ctx, input }) => listConversations(ctx.db, ctx.actor, input)),
  counts: memberProcedure.query(({ ctx }) =>
    conversationCounts(ctx.db, ctx.actor),
  ),
  get: memberProcedure
    .input(z.object({ number }))
    .query(({ ctx, input }) =>
      getConversation(ctx.db, ctx.actor, input.number),
    ),
  reply: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        number,
        body: z.string().min(1).max(MAX_BODY),
        close: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      replyToConversation(ctx.db, ctx.actor, input),
    ),
  update: memberProcedure
    .input(
      z.object({
        number,
        status: z.enum(["open", "closed"]).optional(),
        assigneeId: z.uuid().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => updateConversation(ctx.db, ctx.actor, input)),
});
