import { z } from "zod/v4";
import {
  addDomain,
  checkDomain,
  getDomain,
  listDomains,
  removeDomain,
} from "~/features/domains/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

const byId = z.object({ id: z.uuid() });

export const domainsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listDomains(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(byId)
    .query(({ ctx, input }) => getDomain(ctx.db, ctx.actor, input.id)),
  add: adminProcedure
    .input(z.object({ name: z.string().max(300) }))
    .mutation(({ ctx, input }) => addDomain(ctx.db, ctx.actor, input.name)),
  check: adminProcedure
    .input(byId)
    .mutation(({ ctx, input }) => checkDomain(ctx.db, ctx.actor, input.id)),
  remove: adminProcedure
    .input(byId)
    .mutation(({ ctx, input }) => removeDomain(ctx.db, ctx.actor, input.id)),
});
