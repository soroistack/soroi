import { domainsRouter } from "~/features/domains/server/router";
import { emailsRouter } from "~/features/emails/server/router";
import { keysRouter } from "~/features/keys/server/router";
import { healthRouter } from "~/features/limits/server/router";
import { suppressionsRouter } from "~/features/suppressions/server/router";
import { webhooksRouter } from "~/features/webhooks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  emails: emailsRouter,
  domains: domainsRouter,
  keys: keysRouter,
  health: healthRouter,
  suppressions: suppressionsRouter,
  webhooks: webhooksRouter,
});

export type AppRouter = typeof appRouter;
