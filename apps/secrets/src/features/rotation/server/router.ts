import { visibleRotation } from "~/features/rotation/server/visible-rotation";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const rotationRouter = createTRPCRouter({
  queue: memberProcedure.query(async ({ ctx }) => ({
    items: await visibleRotation(ctx.db, {
      userId: ctx.user.id,
      role: ctx.role,
      workspaceId: ctx.workspace.id,
    }),
    now: new Date(),
  })),
});
