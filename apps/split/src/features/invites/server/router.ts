import { z } from "zod/v4";
import { personRef } from "~/features/groups/server/inputs";
import {
  joinByLink,
  makeInviteLink,
  readInviteLink,
} from "~/features/invites/server/links";
import { auth } from "~/platform/auth";
import {
  createTRPCRouter,
  personProcedure,
  publicProcedure,
} from "~/platform/trpc";

const linkRef = z.object({ token: z.string().max(100) });

export const invitesRouter = createTRPCRouter({
  makeLink: personProcedure
    .input(personRef)
    .mutation(({ ctx, input }) =>
      makeInviteLink(ctx.db, ctx.actor, input.personId),
    ),

  // Works signed out, so a friend sees what they join before they make an account.
  readLink: publicProcedure
    .input(linkRef)
    .query(async ({ ctx, input }) =>
      readInviteLink(ctx.db, input.token, (await auth.user())?.id ?? null),
    ),

  join: personProcedure
    .input(linkRef)
    .mutation(({ ctx, input }) => joinByLink(ctx.db, ctx.actor, input.token)),
});
