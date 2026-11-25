import * as authSchema from "~/features/accounts/server/auth-schema";
import * as adminSchema from "~/features/admin/server/schema";
import * as appDatabasesSchema from "~/features/app-databases/server/schema";
import * as appLogsSchema from "~/features/app-logs/server/schema";
import * as appsSchema from "~/features/apps/server/schema";
import * as assistantSchema from "~/features/assistant/server/schema";
import * as auditSchema from "~/features/audit/server/schema";
import * as backupBoxesSchema from "~/features/backup-boxes/server/schema";
import * as billingSchema from "~/features/billing/server/schema";
import * as bucketsSchema from "~/features/buckets/server/schema";
import * as cloudResourcesSchema from "~/features/cloud-resources/server/schema";
import * as databasesSchema from "~/features/databases/server/schema";
import * as dnsSchema from "~/features/dns/server/schema";
import * as domainsSchema from "~/features/domains/server/schema";
import * as mcpSchema from "~/features/mcp/server/schema";
import * as offsiteBackupsSchema from "~/features/offsite-backups/server/schema";
import * as operationsSchema from "~/features/operations/server/schema";
import * as patchingSchema from "~/features/patching/server/schema";
import * as projectPoolSchema from "~/features/project-pool/server/schema";
import * as serversSchema from "~/features/servers/server/schema";
import * as storageBoxesSchema from "~/features/storage-boxes/server/schema";
import * as vulnerabilitiesSchema from "~/features/vulnerabilities/server/schema";
import * as workspacesSchema from "~/features/workspaces/server/schema";

// Every feature's Drizzle tables. Add a feature's schema here so relational queries can see it.
export const schema = {
  ...authSchema,
  ...adminSchema,
  ...appDatabasesSchema,
  ...appLogsSchema,
  ...appsSchema,
  ...assistantSchema,
  ...auditSchema,
  ...backupBoxesSchema,
  ...billingSchema,
  ...bucketsSchema,
  ...cloudResourcesSchema,
  ...databasesSchema,
  ...dnsSchema,
  ...domainsSchema,
  ...mcpSchema,
  ...offsiteBackupsSchema,
  ...operationsSchema,
  ...patchingSchema,
  ...projectPoolSchema,
  ...serversSchema,
  ...storageBoxesSchema,
  ...vulnerabilitiesSchema,
  ...workspacesSchema,
};
