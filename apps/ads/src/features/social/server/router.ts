import { z } from "zod/v4";
import { SOCIAL_NETWORKS } from "~/features/social/network";
import {
  addProfile,
  briefOf,
  decideItem,
  decidedItems,
  listProfiles,
  listRuns,
  removeProfile,
  saveBrief,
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

  decide: memberProcedure
    .input(
      z.object({
        itemId: z.uuid(),
        status: z.enum(["sent", "skipped"]),
        text: z.string().trim().max(10_000),
      }),
    )
    .mutation(({ ctx, input }) => decideItem(ctx.db, ctx.actor, input)),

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
