import { z } from "zod/v4";
import { SOCIAL_NETWORKS } from "~/features/social/network";
import {
  addProfile,
  approveItem,
  briefOf,
  decidedItems,
  listProfiles,
  listRuns,
  markSent,
  outgoingItems,
  removeProfile,
  reopenItem,
  saveBrief,
  skipItem,
  waitingItems,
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

  approve: memberProcedure
    .input(
      z.object({
        itemId: z.uuid(),
        text: z.string().trim().min(1, "Write the text first.").max(10_000),
      }),
    )
    .mutation(({ ctx, input }) => approveItem(ctx.db, ctx.actor, input)),

  skip: memberProcedure
    .input(z.object({ itemId: z.uuid() }))
    .mutation(({ ctx, input }) => skipItem(ctx.db, ctx.actor, input.itemId)),

  markSent: memberProcedure
    .input(z.object({ itemId: z.uuid() }))
    .mutation(({ ctx, input }) => markSent(ctx.db, ctx.actor, input.itemId)),

  reopen: memberProcedure
    .input(z.object({ itemId: z.uuid() }))
    .mutation(({ ctx, input }) => reopenItem(ctx.db, ctx.actor, input.itemId)),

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
