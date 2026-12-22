import { feedbackRouter } from "~/features/feedback/server/router";
import { gitRouter } from "~/features/git/server/router";
import { importRouter } from "~/features/import/server/router";
import { issuesRouter } from "~/features/issues/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  feedback: feedbackRouter,
  git: gitRouter,
  import: importRouter,
  issues: issuesRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
