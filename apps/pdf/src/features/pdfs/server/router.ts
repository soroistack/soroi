import { z } from "zod/v4";
import {
  deletePdf,
  getPdf,
  listPdfs,
  renamePdf,
  usage,
} from "~/features/pdfs/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.string().max(64);

export const pdfsRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ query: z.string().max(200).default("") }).optional())
    .query(async ({ ctx, input }) => ({
      pdfs: await listPdfs(ctx.db, ctx.actor.workspaceId, input?.query ?? ""),
      usage: await usage(ctx.db, ctx.actor.workspaceId),
      now: new Date(),
    })),
  get: memberProcedure.input(z.object({ id })).query(async ({ ctx, input }) => {
    const row = await getPdf(ctx.db, ctx.actor, input.id);
    return {
      id: row.id,
      name: row.name,
      size: row.size,
      pageCount: row.pageCount,
      updatedAt: row.updatedAt,
    };
  }),
  rename: memberProcedure
    .input(z.object({ id, name: z.string().min(1).max(255) }))
    .mutation(({ ctx, input }) => renamePdf(ctx.db, ctx.actor, input)),
  delete: memberProcedure
    .input(z.object({ id }))
    .mutation(({ ctx, input }) => deletePdf(ctx.db, ctx.actor, input.id)),
});
