import { z } from "zod/v4";
import {
  createPagesInput,
  FILL_BATCH,
  knownPagesInput,
  TITLE_MAX,
} from "~/features/import/import-input";
import {
  createImportedPages,
  fillImportedPages,
  knownPages,
} from "~/features/import/server/service";
import { docSchema } from "~/features/pages/server/router";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const importRouter = createTRPCRouter({
  // A mutation only because thousands of ids do not fit in the URL of a query.
  known: memberProcedure
    .input(knownPagesInput)
    .mutation(({ ctx, input }) =>
      knownPages(ctx.db, ctx.workspace.id, ctx.user.id, input.importIds),
    ),

  create: memberProcedure
    .input(createPagesInput)
    .mutation(({ ctx, input }) =>
      createImportedPages(ctx.db, ctx.workspace.id, ctx.user.id, input),
    ),

  fill: memberProcedure
    .input(
      z.object({
        pages: z
          .array(
            z.object({
              id: z.uuid(),
              title: z.string().max(TITLE_MAX),
              doc: docSchema,
            }),
          )
          .min(1)
          .max(FILL_BATCH),
      }),
    )
    .mutation(({ ctx, input }) =>
      fillImportedPages(ctx.db, ctx.workspace.id, ctx.user.id, input.pages),
    ),
});
