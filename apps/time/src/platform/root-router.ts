import { adminRouter } from "~/features/admin/server/router";
import { entriesRouter } from "~/features/entries/server/router";
import { membersRouter } from "~/features/members/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { questionsRouter } from "~/features/questions/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  entries: entriesRouter,
  projects: projectsRouter,
  admin: adminRouter,
  questions: questionsRouter,
  members: membersRouter,
});

export type AppRouter = typeof appRouter;
