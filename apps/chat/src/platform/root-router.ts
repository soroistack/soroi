import { bridgesRouter } from "~/features/bridges/server/router";
import { callsRouter } from "~/features/calls/server/router";
import { channelsRouter } from "~/features/channels/server/router";
import { emojisRouter } from "~/features/emojis/server/router";
import { gifsRouter } from "~/features/gifs/server/router";
import { membersRouter } from "~/features/members/server/router";
import { messagesRouter } from "~/features/messages/server/router";
import { personalRouter } from "~/features/personal/server/router";
import { pushRouter } from "~/features/push/server/router";
import { syncRouter } from "~/features/sync/server/router";
import { webhooksRouter } from "~/features/webhooks/server/router";
import {
  createTRPCRouter,
  memberProcedure,
  personalProcedure,
} from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  personal: createTRPCRouter({
    ...personalRouter,
    messages: messagesRouter(personalProcedure),
    emojis: emojisRouter(personalProcedure),
    calls: callsRouter(personalProcedure),
    gifs: gifsRouter(personalProcedure),
  }),
  calls: callsRouter(memberProcedure),
  channels: channelsRouter,
  messages: messagesRouter(memberProcedure),
  members: membersRouter,
  emojis: emojisRouter(memberProcedure),
  gifs: gifsRouter(memberProcedure),
  push: pushRouter,
  sync: syncRouter,
  webhooks: webhooksRouter,
  bridges: bridgesRouter,
});

export type AppRouter = typeof appRouter;
