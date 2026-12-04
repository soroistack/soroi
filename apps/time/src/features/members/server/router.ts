import { workspaceMembers } from "~/features/members/server/members";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const membersRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    workspaceMembers(ctx.db, ctx.actor.workspaceId),
  ),
});
