import { z } from "zod/v4";
import { KEY_ACCESS } from "~/features/keys/server/schema";
import { createKey, listKeys, revokeKey } from "~/features/keys/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const keysRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listKeys(ctx.db, ctx.actor)),
  create: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(60),
        access: z.enum(KEY_ACCESS),
      }),
    )
    .mutation(({ ctx, input }) => createKey(ctx.db, ctx.actor, input)),
  revoke: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => revokeKey(ctx.db, ctx.actor, input.id)),
});
