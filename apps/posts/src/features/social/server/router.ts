import { z } from "zod/v4";
import {
  dailyAtSchema,
  itemInput,
  queuePostInput,
} from "~/features/social/input";
import { SOCIAL_NETWORKS } from "~/features/social/network";
import {
  addProfile,
  briefOf,
  decidedItems,
  itemsOfPost,
  listProfiles,
  listRuns,
  markSent,
  outgoingItems,
  queuePost,
  removeProfile,
  reopenItem,
  saveBrief,
  saveWorker,
  skipItem,
  waitingItems,
  workerOf,
} from "~/features/social/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const socialRouter = createTRPCRouter({
  waiting: memberProcedure.query(({ ctx }) =>
    waitingItems(ctx.db, ctx.workspace.id),
  ),

  decided: memberProcedure.query(({ ctx }) =>
    decidedItems(ctx.db, ctx.workspace.id),
  ),

  runs: memberProcedure.query(({ ctx }) => listRuns(ctx.db, ctx.workspace.id)),

  outgoing: memberProcedure.query(({ ctx }) =>
    outgoingItems(ctx.db, ctx.workspace.id),
  ),

  ofPost: memberProcedure
    .input(z.object({ postId: z.uuid() }))
    .query(({ ctx, input }) =>
      itemsOfPost(ctx.db, ctx.workspace.id, input.postId),
    ),

  queuePost: memberProcedure
    .input(queuePostInput)
    .mutation(({ ctx, input }) => queuePost(ctx.db, ctx.actor, input)),

  skip: memberProcedure
    .input(itemInput)
    .mutation(({ ctx, input }) => skipItem(ctx.db, ctx.actor, input.itemId)),

  markSent: memberProcedure
    .input(itemInput)
    .mutation(({ ctx, input }) => markSent(ctx.db, ctx.actor, input.itemId)),

  reopen: memberProcedure
    .input(itemInput)
    .mutation(({ ctx, input }) => reopenItem(ctx.db, ctx.actor, input.itemId)),

  worker: memberProcedure.query(({ ctx }) =>
    workerOf(ctx.db, ctx.workspace.id),
  ),

  look: memberProcedure.mutation(({ ctx }) =>
    saveWorker(ctx.db, ctx.workspace.id, { requestedAt: new Date() }),
  ),

  saveDailyAt: memberProcedure
    .input(z.object({ dailyAt: dailyAtSchema }))
    .mutation(({ ctx, input }) => saveWorker(ctx.db, ctx.workspace.id, input)),

  profiles: memberProcedure.query(({ ctx }) =>
    listProfiles(ctx.db, ctx.workspace.id),
  ),

  addProfile: memberProcedure
    .input(
      z.object({
        network: z.enum(SOCIAL_NETWORKS),
        handle: z
          .string()
          .trim()
          .transform((value) => value.replace(/^(@|u\/)/, ""))
          .pipe(z.string().min(1, "Write the account's name.").max(80)),
      }),
    )
    .mutation(({ ctx, input }) => addProfile(ctx.db, ctx.actor, input)),

  removeProfile: memberProcedure
    .input(z.object({ profileId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      removeProfile(ctx.db, ctx.workspace.id, input.profileId),
    ),

  brief: memberProcedure.query(({ ctx }) => briefOf(ctx.db, ctx.workspace.id)),

  saveBrief: memberProcedure
    .input(z.object({ text: z.string().trim().max(5_000) }))
    .mutation(({ ctx, input }) => saveBrief(ctx.db, ctx.actor, input.text)),
});
