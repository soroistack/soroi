import { z } from "zod/v4";
import { entryInput, entryRef } from "~/features/entries/server/inputs";
import {
  deleteEntry,
  getGroup,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const entriesRouter = createTRPCRouter({
  group: memberProcedure
    .input(z.object({ groupId: z.uuid() }))
    .query(({ ctx, input }) => getGroup(ctx.db, ctx.actor, input.groupId)),

  save: memberProcedure
    .input(entryInput)
    .mutation(({ ctx, input }) => saveEntry(ctx.db, ctx.actor, input)),

  delete: memberProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      deleteEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),

  restore: memberProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      restoreEntry(ctx.db, ctx.actor, input.entryId, input.baseRevision),
    ),
});
