import { z } from "zod/v4";
import { entryRef, entrySaveInput } from "~/features/entries/server/inputs";
import { getReceipt } from "~/features/entries/server/receipts";
import {
  confirmPayment,
  deleteEntry,
  getGroup,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import { claimInvites } from "~/features/invites/server/service";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

export const entriesRouter = createTRPCRouter({
  group: personProcedure
    .input(z.object({ groupId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      await claimInvites(ctx.db, ctx.actor, ctx.user);
      return getGroup(ctx.db, ctx.actor, input.groupId);
    }),

  save: personProcedure
    .input(entrySaveInput)
    .mutation(({ ctx, input }) => saveEntry(ctx.db, ctx.actor, input)),

  receipt: personProcedure
    .input(z.object({ receiptId: z.uuid() }))
    .query(({ ctx, input }) => getReceipt(ctx.db, ctx.actor, input.receiptId)),

  delete: personProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      deleteEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),

  // The receiver says the payment arrived.
  confirm: personProcedure
    .input(z.object({ entryId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      confirmPayment(ctx.db, ctx.actor, input.entryId),
    ),

  restore: personProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      restoreEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),
});
