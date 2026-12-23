import { z } from "zod/v4";
import {
  cancelUpload,
  listImports,
  startImport,
} from "~/features/imports/server/service";
import { createTRPCRouter, mailboxProcedure } from "~/platform/trpc";

export const importsRouter = createTRPCRouter({
  list: mailboxProcedure.query(({ ctx }) => listImports(ctx.db, ctx.mailbox)),
  start: mailboxProcedure
    .input(
      z.object({
        name: z.string().min(1).max(300),
        size: z.number().int().positive(),
      }),
    )
    .mutation(({ ctx, input }) => startImport(ctx.db, ctx.mailbox, input)),
  cancel: mailboxProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => cancelUpload(ctx.db, ctx.mailbox, input.id)),
});
