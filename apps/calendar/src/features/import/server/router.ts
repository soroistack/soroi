import {
  knownEventsInput,
  runImportInput,
} from "~/features/import/import-input";
import { importEvents, knownEvents } from "~/features/import/server/service";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

export const importRouter = createTRPCRouter({
  // A mutation only because thousands of ids do not fit in the URL of a query.
  known: personProcedure
    .input(knownEventsInput)
    .mutation(({ ctx, input }) =>
      knownEvents(ctx.db, ctx.actor, input.importIds),
    ),

  run: personProcedure
    .input(runImportInput)
    .mutation(({ ctx, input }) => importEvents(ctx.db, ctx.actor, input)),
});
