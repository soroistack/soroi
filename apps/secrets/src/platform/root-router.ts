import { accessRouter } from "~/features/access/server/router";
import { activityRouter } from "~/features/activity/server/router";
import { e2eRouter } from "~/features/e2e/server/router";
import { peopleRouter } from "~/features/people/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { rotationRouter } from "~/features/rotation/server/router";
import { secretsRouter } from "~/features/secrets/server/router";
import { sharesRouter } from "~/features/shares/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  secrets: secretsRouter,
  access: accessRouter,
  people: peopleRouter,
  rotation: rotationRouter,
  activity: activityRouter,
  shares: sharesRouter,
  e2e: e2eRouter,
});

export type AppRouter = typeof appRouter;
