import { z } from "zod/v4";
import { addressSchema } from "~/features/publishing/address";
import {
  choose,
  chooseServer,
  publish,
  publishingState,
  setAddress,
  unpublish,
} from "~/features/publishing/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.uuid();

export const publishingRouter = createTRPCRouter({
  state: memberProcedure
    .input(z.object({ id }))
    .query(({ ctx, input }) => publishingState(ctx.db, ctx.actor, input.id)),
  choose: memberProcedure
    .input(
      z.object({
        id,
        keys: z.array(z.string().max(600)).min(1).max(3_500),
        shown: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => choose(ctx.db, ctx.actor, input)),
  chooseServer: memberProcedure
    .input(z.object({ id, url: z.string().max(500), shown: z.boolean() }))
    .mutation(({ ctx, input }) => chooseServer(ctx.db, ctx.actor, input)),
  setAddress: memberProcedure
    .input(z.object({ id, slug: addressSchema }))
    .mutation(({ ctx, input }) => setAddress(ctx.db, ctx.actor, input)),
  publish: memberProcedure
    .input(z.object({ id, version: z.number().int() }))
    .mutation(({ ctx, input }) => publish(ctx.db, ctx.actor, input)),
  unpublish: memberProcedure
    .input(z.object({ id }))
    .mutation(({ ctx, input }) => unpublish(ctx.db, ctx.actor, input.id)),
});
