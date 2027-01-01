import { z } from "zod/v4";
import {
  accountInput,
  brandInput,
  brandNameInput,
  dailyAtSchema,
  itemInput,
} from "~/features/social/input";
import {
  addAccount,
  addBrand,
  brandOf,
  decidedItems,
  listBrands,
  listRuns,
  markSent,
  outgoingItems,
  removeAccount,
  removeBrand,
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

  brands: memberProcedure.query(({ ctx }) =>
    listBrands(ctx.db, ctx.workspace.id),
  ),

  brand: memberProcedure
    .input(brandInput)
    .query(({ ctx, input }) =>
      brandOf(ctx.db, ctx.workspace.id, input.brandId),
    ),

  addBrand: memberProcedure
    .input(brandNameInput)
    .mutation(({ ctx, input }) => addBrand(ctx.db, ctx.actor, input.name)),

  removeBrand: memberProcedure
    .input(brandInput)
    .mutation(({ ctx, input }) =>
      removeBrand(ctx.db, ctx.workspace.id, input.brandId),
    ),

  saveBrief: memberProcedure
    .input(brandInput.extend({ text: z.string().trim().max(5_000) }))
    .mutation(({ ctx, input }) =>
      saveBrief(ctx.db, ctx.workspace.id, input.brandId, input.text),
    ),

  addAccount: memberProcedure
    .input(accountInput)
    .mutation(({ ctx, input }) => addAccount(ctx.db, ctx.actor, input)),

  removeAccount: memberProcedure
    .input(z.object({ accountId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      removeAccount(ctx.db, ctx.workspace.id, input.accountId),
    ),
});
