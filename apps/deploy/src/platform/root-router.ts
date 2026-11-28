import { adminRouter } from "~/features/admin/server/router";
import { appDatabasesRouter } from "~/features/app-databases/server/router";
import { appLogsRouter } from "~/features/app-logs/server/router";
import { appsRouter } from "~/features/apps/server/router";
import { assistantRouter } from "~/features/assistant/server/router";
import { auditRouter } from "~/features/audit/server/router";
import { backupBoxesRouter } from "~/features/backup-boxes/server/router";
import { billingRouter } from "~/features/billing/server/router";
import { bucketsRouter } from "~/features/buckets/server/router";
import { certificatesRouter } from "~/features/certificates/server/router";
import { costsRouter } from "~/features/costs/server/router";
import { databasesRouter } from "~/features/databases/server/router";
import { dnsRouter } from "~/features/dns/server/router";
import { dokkrHostRouter } from "~/features/dokkr-host/server/router";
import { domainsRouter } from "~/features/domains/server/router";
import { firewallsRouter } from "~/features/firewalls/server/router";
import { homeRouter } from "~/features/home/server/router";
import { ipsRouter } from "~/features/ips/server/router";
import { loadBalancersRouter } from "~/features/load-balancers/server/router";
import { locationsRouter } from "~/features/locations/server/router";
import { mcpRouter } from "~/features/mcp/server/router";
import { networksRouter } from "~/features/networks/server/router";
import { offsiteBackupsRouter } from "~/features/offsite-backups/server/router";
import { operationsRouter } from "~/features/operations/server/router";
import { patchingRouter } from "~/features/patching/server/router";
import { placementGroupsRouter } from "~/features/placement-groups/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { serversRouter } from "~/features/servers/server/router";
import { snapshotsRouter } from "~/features/snapshots/server/router";
import { sshKeysRouter } from "~/features/ssh-keys/server/router";
import { storageBoxesRouter } from "~/features/storage-boxes/server/router";
import { volumesRouter } from "~/features/volumes/server/router";
import { vulnerabilitiesRouter } from "~/features/vulnerabilities/server/router";
import { workspacesRouter } from "~/features/workspaces/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  admin: adminRouter,
  appDatabases: appDatabasesRouter,
  appLogs: appLogsRouter,
  offsiteBackups: offsiteBackupsRouter,
  dokkrHost: dokkrHostRouter,
  apps: appsRouter,
  assistant: assistantRouter,
  audit: auditRouter,
  backupBoxes: backupBoxesRouter,
  billing: billingRouter,
  buckets: bucketsRouter,
  certificates: certificatesRouter,
  costs: costsRouter,
  dns: dnsRouter,
  domains: domainsRouter,
  databases: databasesRouter,
  firewalls: firewallsRouter,
  home: homeRouter,
  ips: ipsRouter,
  loadBalancers: loadBalancersRouter,
  locations: locationsRouter,
  mcp: mcpRouter,
  networks: networksRouter,
  operations: operationsRouter,
  patching: patchingRouter,
  placementGroups: placementGroupsRouter,
  projects: projectsRouter,
  servers: serversRouter,
  snapshots: snapshotsRouter,
  sshKeys: sshKeysRouter,
  storageBoxes: storageBoxesRouter,
  volumes: volumesRouter,
  vulnerabilities: vulnerabilitiesRouter,
  workspaces: workspacesRouter,
});

export type AppRouter = typeof appRouter;
