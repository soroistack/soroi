import { apiTokensRouter } from "~/features/api-tokens/server/router";
import { branchesRouter } from "~/features/branches/server/router";
import { commentsRouter } from "~/features/comments/server/router";
import { locationsRouter } from "~/features/locations/server/router";
import { overlayRouter } from "~/features/overlay/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { syncRouter } from "~/features/sync/server/router";
import { translationsRouter } from "~/features/translations/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  translations: translationsRouter,
  branches: branchesRouter,
  apiTokens: apiTokensRouter,
  overlay: overlayRouter,
  sync: syncRouter,
  comments: commentsRouter,
  locations: locationsRouter,
});

export type AppRouter = typeof appRouter;
