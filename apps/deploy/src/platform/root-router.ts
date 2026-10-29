import { adminRouter } from "~/features/admin/server/router";
import { auditRouter } from "~/features/audit/server/router";
import { billingRouter } from "~/features/billing/server/router";
import { firewallsRouter } from "~/features/firewalls/server/router";
import { ipsRouter } from "~/features/ips/server/router";
import { locationsRouter } from "~/features/locations/server/router";
import { mcpRouter } from "~/features/mcp/server/router";
import { networksRouter } from "~/features/networks/server/router";
import { operationsRouter } from "~/features/operations/server/router";
import { placementGroupsRouter } from "~/features/placement-groups/server/router";
import { serversRouter } from "~/features/servers/server/router";
import { snapshotsRouter } from "~/features/snapshots/server/router";
import { sshKeysRouter } from "~/features/ssh-keys/server/router";
import { volumesRouter } from "~/features/volumes/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  admin: adminRouter,
  audit: auditRouter,
  billing: billingRouter,
  firewalls: firewallsRouter,
  ips: ipsRouter,
  locations: locationsRouter,
  mcp: mcpRouter,
  networks: networksRouter,
  operations: operationsRouter,
  placementGroups: placementGroupsRouter,
  servers: serversRouter,
  snapshots: snapshotsRouter,
  sshKeys: sshKeysRouter,
  volumes: volumesRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
