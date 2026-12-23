import { channelsRouter } from "~/features/channels/server/router";
import { conversationsRouter } from "~/features/conversations/server/router";
import { inboxRouter } from "~/features/inbox/server/router";
import { membersRouter } from "~/features/members/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  channels: channelsRouter,
  conversations: conversationsRouter,
  inbox: inboxRouter,
  members: membersRouter,
});

export type AppRouter = typeof appRouter;
