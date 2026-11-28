import { z } from "zod/v4";
import { auth, ROLES } from "~/platform/auth";
import { unwrapAuth } from "~/platform/auth-result";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

const person = z.object({ userId: z.uuid() });

export const peopleRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => {
    const isAdmin = ctx.role !== "member";
    return {
      isAdmin,
      meId: ctx.user.id,
      myRole: ctx.role,
      members: await auth.workspaces.members(),
      invites: isAdmin ? await auth.workspaces.invites() : [],
      now: new Date(),
    };
  }),

  invite: adminProcedure
    .input(
      z.object({
        email: z.email("Enter a valid e-mail address."),
        role: z.enum(ROLES),
      }),
    )
    .mutation(({ input }) => unwrapAuth(() => auth.workspaces.invite(input))),

  revokeInvite: adminProcedure
    .input(z.object({ email: z.string() }))
    .mutation(({ input }) =>
      unwrapAuth(() => auth.workspaces.revokeInvite(input)),
    ),

  setRole: adminProcedure
    .input(person.extend({ role: z.enum(ROLES) }))
    .mutation(({ input }) => unwrapAuth(() => auth.workspaces.setRole(input))),

  // Removes the person from the workspace in every app at once, because all apps read these members.
  remove: adminProcedure
    .input(person)
    .mutation(({ input }) =>
      unwrapAuth(() => auth.workspaces.removeMember(input)),
    ),
});
