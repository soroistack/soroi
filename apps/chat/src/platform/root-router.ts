import { channelsRouter } from "~/features/channels/server/router";
import { membersRouter } from "~/features/members/server/router";
import { messagesRouter } from "~/features/messages/server/router";
import { syncRouter } from "~/features/sync/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  channels: channelsRouter,
  messages: messagesRouter,
  members: membersRouter,
  sync: syncRouter,
});

export type AppRouter = typeof appRouter;
