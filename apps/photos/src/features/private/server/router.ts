import { setTimeout as wait } from "node:timers/promises";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  checkPassword,
  createPassword,
  deletePrivate,
  hasPassword,
  moveIn,
  moveOut,
  privateItems,
} from "~/features/private/server/service";
import {
  isUnlocked,
  markLocked,
  markUnlocked,
} from "~/features/private/server/unlock-cookie";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const ids = z.array(z.uuid()).min(1).max(5000);
const password = z.string().min(1).max(200);

const unlockedProcedure = personProcedure.use(({ ctx, next }) => {
  if (!isUnlocked(ctx.actor))
    throw new TRPCError({ code: "FORBIDDEN", message: "Private is locked." });
  return next();
});

export const privateRouter = createTRPCRouter({
  status: personProcedure.query(async ({ ctx }) => ({
    hasPassword: await hasPassword(ctx.db, ctx.actor),
    unlocked: isUnlocked(ctx.actor),
  })),
  createPassword: personProcedure
    .input(z.object({ password }))
    .mutation(async ({ ctx, input }) => {
      await createPassword(ctx.db, ctx.actor, input.password);
      return markUnlocked(ctx.actor);
    }),
  unlock: personProcedure
    .input(z.object({ password }))
    .mutation(async ({ ctx, input }) => {
      if (!(await checkPassword(ctx.db, ctx.actor, input.password))) {
        // Slows down guessing.
        await wait(800);
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Wrong password.",
        });
      }
      return markUnlocked(ctx.actor);
    }),
  lock: personProcedure.mutation(() => markLocked()),
  items: unlockedProcedure.query(({ ctx }) => privateItems(ctx.db, ctx.actor)),
  moveIn: personProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => moveIn(ctx.db, ctx.actor, input.ids)),
  moveOut: unlockedProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => moveOut(ctx.db, ctx.actor, input.ids)),
  delete: unlockedProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => deletePrivate(ctx.db, ctx.actor, input.ids)),
});
