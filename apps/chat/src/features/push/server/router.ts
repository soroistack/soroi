import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  isPushToken,
  registerDevice,
  removeDevices,
} from "~/features/push/server/service";
import { auth } from "~/platform/auth";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

async function phoneSession() {
  const current = await auth.session();
  if (current?.session.method !== "token")
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Only the phone app gets push notices.",
    });
  return current.session;
}

export const pushRouter = createTRPCRouter({
  register: memberProcedure
    .input(z.object({ token: z.string().refine(isPushToken) }))
    .mutation(async ({ ctx, input }) => {
      const { id } = await phoneSession();
      await registerDevice(ctx.db, ctx.actor, {
        token: input.token,
        apiTokenId: id,
      });
      return { ok: true };
    }),
  unregister: memberProcedure.mutation(async ({ ctx }) => {
    const { id } = await phoneSession();
    await removeDevices(ctx.db, ctx.actor, id);
    return { ok: true };
  }),
});
