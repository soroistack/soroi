import { z } from "zod/v4";
import {
  claimInvites,
  invite,
  listAccess,
  openPage,
  removeAccess,
  sharedWithMe,
} from "~/features/access/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  viewerProcedure,
} from "~/platform/trpc";

const pageInput = z.object({ pageId: z.uuid() });

export const accessRouter = createTRPCRouter({
  // Everyone who sees the page sees who else has access.
  list: viewerProcedure.input(pageInput).query(async ({ ctx, input }) => {
    await openPage(ctx.db, ctx.user, ctx.workspaceId, input.pageId);
    return listAccess(ctx.db, input.pageId);
  }),

  invite: memberProcedure
    .input(pageInput.extend({ email: z.email().max(254) }))
    .mutation(({ ctx, input }) =>
      invite(ctx.db, ctx.user.id, ctx.workspace.id, input.pageId, input.email),
    ),

  remove: viewerProcedure
    .input(z.object({ accessId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      removeAccess(ctx.db, ctx.user, ctx.workspaceId, input.accessId),
    ),

  withMe: viewerProcedure.query(async ({ ctx }) => {
    await claimInvites(ctx.db, ctx.user);
    return sharedWithMe(ctx.db, ctx.user.id);
  }),
});
