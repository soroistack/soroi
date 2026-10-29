import { adminRouter } from "~/features/admin/server/router";
import { auditRouter } from "~/features/audit/server/router";
import { billingRouter } from "~/features/billing/server/router";
import { locationsRouter } from "~/features/locations/server/router";
import { mcpRouter } from "~/features/mcp/server/router";
import { operationsRouter } from "~/features/operations/server/router";
import { sshKeysRouter } from "~/features/ssh-keys/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  admin: adminRouter,
  audit: auditRouter,
  billing: billingRouter,
  locations: locationsRouter,
  mcp: mcpRouter,
  operations: operationsRouter,
  sshKeys: sshKeysRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
