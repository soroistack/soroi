import { bridgesRouter } from "~/features/bridges/server/router";
import { callsRouter } from "~/features/calls/server/router";
import { channelsRouter } from "~/features/channels/server/router";
import { emojisRouter } from "~/features/emojis/server/router";
import { gifsRouter } from "~/features/gifs/server/router";
import { membersRouter } from "~/features/members/server/router";
import { messagesRouter } from "~/features/messages/server/router";
import { pushRouter } from "~/features/push/server/router";
import { syncRouter } from "~/features/sync/server/router";
import { webhooksRouter } from "~/features/webhooks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  calls: callsRouter,
  channels: channelsRouter,
  messages: messagesRouter,
  members: membersRouter,
  emojis: emojisRouter,
  gifs: gifsRouter,
  push: pushRouter,
  sync: syncRouter,
  webhooks: webhooksRouter,
  bridges: bridgesRouter,
});

export type AppRouter = typeof appRouter;
