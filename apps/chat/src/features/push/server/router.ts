import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  isPushToken,
  registerDevice,
  removeDevice,
} from "~/features/push/server/service";
import { auth } from "~/platform/auth";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const input = z.object({ token: z.string().refine(isPushToken) });

export const pushRouter = createTRPCRouter({
  register: memberProcedure.input(input).mutation(async ({ ctx, input }) => {
    const current = await auth.session();
    if (current?.session.method !== "token")
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only the phone app gets push notices.",
      });
    await registerDevice(ctx.db, ctx.actor, {
      token: input.token,
      apiTokenId: current.session.id,
    });
    return { ok: true };
  }),
  unregister: memberProcedure.input(input).mutation(async ({ ctx, input }) => {
    await removeDevice(ctx.db, ctx.actor, input.token);
    return { ok: true };
  }),
});
