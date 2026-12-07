import { z } from "zod/v4";
import { entryInput, entryRef } from "~/features/entries/server/inputs";
import {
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
    .input(entryInput)
    .mutation(({ ctx, input }) => saveEntry(ctx.db, ctx.actor, input)),

  delete: personProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      deleteEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),

  restore: personProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      restoreEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),
});
