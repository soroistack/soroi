import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { unreadChannelCounts } from "~/features/channels/server/service";
import { personalActor } from "~/features/personal/server/actor";
import { personalWaiting } from "~/features/personal/server/waiting";
import { auth } from "~/platform/auth";
import { createTRPCRouter, userProcedure } from "~/platform/trpc";

export const spacesRouter = createTRPCRouter({
  list: userProcedure.query(async ({ ctx }) => {
    const workspaces = (await auth.workspaces.list()).map(
      (row) => row.workspace,
    );
    const unread = await unreadChannelCounts(
      ctx.db,
      ctx.user.id,
      workspaces.map((workspace) => workspace.id),
    );
    const me = personalActor(await auth.session());
    const personal = me && (await personalWaiting(ctx.db, me, ctx.user));
    return [
      ...(personal
        ? [{ id: PERSONAL_SPACE, name: "Personal", unread: personal.total }]
        : []),
      ...workspaces.map(({ id, name }) => ({
        id,
        name,
        unread: unread[id] ?? 0,
      })),
    ];
  }),
});
