import { adminRouter } from "~/features/admin/server/router";
import { auditRouter } from "~/features/audit/server/router";
import { locationsRouter } from "~/features/locations/server/router";
import { operationsRouter } from "~/features/operations/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  admin: adminRouter,
  audit: auditRouter,
  locations: locationsRouter,
  operations: operationsRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
