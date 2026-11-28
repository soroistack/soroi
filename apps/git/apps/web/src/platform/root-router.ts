import { accessTokensRouter } from "~/features/access-tokens/server/router";
import { accountsRouter } from "~/features/accounts/server/router";
import { browseRouter } from "~/features/browse/server/router";
import { integrationsRouter } from "~/features/integrations/server/router";
import { linkedRouter } from "~/features/linked/server/router";
import { mergeRequestsRouter } from "~/features/merge-requests/server/router";
import { mirrorsRouter } from "~/features/mirrors/server/router";
import {
  pipelinesRouter,
  runnersRouter,
} from "~/features/pipelines/server/router";
import { reposRouter } from "~/features/repos/server/router";
import { sshKeysRouter } from "~/features/ssh-keys/server/router";
import { webhooksRouter } from "~/features/webhooks/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  accessTokens: accessTokensRouter,
  accounts: accountsRouter,
  browse: browseRouter,
  integrations: integrationsRouter,
  linked: linkedRouter,
  mergeRequests: mergeRequestsRouter,
  mirrors: mirrorsRouter,
  pipelines: pipelinesRouter,
  repos: reposRouter,
  runners: runnersRouter,
  sshKeys: sshKeysRouter,
  webhooks: webhooksRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
