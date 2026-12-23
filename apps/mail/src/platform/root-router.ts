import { draftsRouter } from "~/features/compose/server/router";
import { importsRouter } from "~/features/imports/server/router";
import { mailboxRouter } from "~/features/mailbox/server/router";
import { threadsRouter } from "~/features/threads/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  threads: threadsRouter,
  drafts: draftsRouter,
  imports: importsRouter,
  mailbox: mailboxRouter,
});

export type AppRouter = typeof appRouter;
