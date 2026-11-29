import { issuesRouter } from "~/features/issues/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  issues: issuesRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
